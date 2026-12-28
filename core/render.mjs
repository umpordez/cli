import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    buildReplacements,
    includesForComponents,
    rootFilesForComponents
} from './template-variables.mjs';
import { applyLocales } from './languages.mjs';
import { LAYERS, docFlags } from './layers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.join(__dirname, '..', 'template');
const LAYERS_DIR = '_layers';

const BINARY_EXTENSIONS = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg',
    '.woff', '.woff2', '.ttf', '.eot', '.otf',
    '.zip', '.tar', '.gz', '.br',
    '.pdf', '.mp3', '.mp4', '.webm', '.ogg'
]);

const IGNORED = new Set([
    '.DS_Store', 'Thumbs.db', 'node_modules', 'settings.local.json'
]);

const ALWAYS_DIRS = new Set(['.claude', '.agents']);
const ALWAYS_FILES = new Set(['gitignore', '.editorconfig', '.nvmrc']);

export function isBinary(filePath) {
    return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

async function listFiles(root, prefix = '') {
    const out = new Map();
    const entries = await fs.promises.readdir(
        path.join(root, prefix), { withFileTypes: true }
    );
    for (const entry of entries) {
        if (IGNORED.has(entry.name)) {
            continue;
        }
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            for (const [k, v] of await listFiles(root, rel)) {
                out.set(k, v);
            }
        } else {
            out.set(rel, path.join(root, rel));
        }
    }
    return out;
}

function shipsWithComponents(rel, components) {
    const [top, sub] = rel.split('/');
    if (sub === undefined) {
        return ALWAYS_FILES.has(top)
            || rootFilesForComponents(components).includes(top);
    }
    const includes = includesForComponents(components);
    return ALWAYS_DIRS.has(top)
        || includes.includes(top === 'ui' ? `ui/${sub}` : top);
}

function isUnder(rel, target) {
    return rel === target || rel.startsWith(`${target}/`);
}

function applyPlaceholders(content, replacements) {
    let out = content;
    for (const [key, value] of Object.entries(replacements)) {
        out = out.replaceAll(key, () => value);
    }
    return out;
}

const BLOCKS = [
    [/\.md$/, /^[ ]*<!-- if (.+?) -->\n([^]*?)^[ ]*<!-- end -->\n/gm],
    [
        /\.(conf|service|sh|sample)$/,
        /^[ ]*#: if (.+)\n([^]*?)^[ ]*#: end\n/gm
    ],
    [/\.[jt]sx?$/, /^[ ]*\/\/: if (.+)\n([^]*?)^[ ]*\/\/: end\n/gm]
];

const LINE = /^(.*\S) +<!-- if (.+?) -->(.*)\n/gm;

function holds(rel, condition, flags) {
    return condition.trim().split(' ').every(word => {
        const name = word.replace('!', '');
        if (!Object.hasOwn(flags, name)) {
            throw new Error(`Unknown flag in ${rel}: ${name}`);
        }
        return flags[name] !== word.startsWith('!');
    });
}

function applyConditions(rel, text, flags) {
    const [, block] = BLOCKS.find(([files]) => files.test(rel)) ?? [];
    if (!block) {
        return text;
    }
    const out = text.replace(
        block,
        (_, condition, body) => holds(rel, condition, flags) ? body : ''
    );
    const lines = !rel.endsWith('.md') ? out : out.replace(
        LINE,
        (_, start, condition, end) => holds(rel, condition, flags)
            ? `${start}${end}\n`
            : ''
    );
    return lines === text ? text : lines.replace(/\n{3,}/g, '\n\n');
}

function closeGaps(rel, text) {
    return rel.endsWith('.md') ? text.replace(/\n{3,}/g, '\n\n') : text;
}

function projectPath(rel, slug) {
    const out = rel.replaceAll('{{PROJECT_SLUG}}', slug);
    return path.posix.basename(out) === 'gitignore'
        ? path.posix.join(path.posix.dirname(out), '.gitignore')
        : out;
}

export async function renderTemplate(details) {
    const all = await listFiles(TEMPLATE_DIR);
    const base = new Map();
    for (const [rel, abs] of all) {
        if (!rel.startsWith(`${LAYERS_DIR}/`)
            && shipsWithComponents(rel, details.components)) {
            base.set(rel, abs);
        }
    }

    const sources = new Map(base);
    const patches = [];
    for (const layer of LAYERS.filter(l => l.when(details))) {
        const exclude = typeof layer.exclude === 'function'
            ? layer.exclude(details)
            : layer.exclude;
        for (const rel of [...sources.keys()]) {
            if (exclude?.some(target => isUnder(rel, target))) {
                sources.delete(rel);
            }
        }
        for (const rel of layer.include ?? []) {
            sources.set(rel, base.get(rel));
        }
        for (const { from, to, paths } of [layer.reuse ?? []].flat()) {
            for (const rel of paths) {
                sources.set(`${to}/${rel}`, all.get(`${from}/${rel}`));
            }
        }
        const prefix = `${LAYERS_DIR}/${layer.name}/`;
        for (const [rel, abs] of all) {
            if (rel.startsWith(prefix)) {
                sources.set(rel.slice(prefix.length), abs);
            }
        }
        patches.push(...Object.entries(layer.patch ?? {}));
    }

    const replacements = buildReplacements(details);
    const flags = docFlags(details);
    const out = new Map();
    for (const [rel, abs] of sources) {
        let content = await fs.promises.readFile(abs);
        if (!isBinary(abs)) {
            let text = content.toString('utf8');
            text = applyConditions(rel, text, flags);
            text = closeGaps(rel, applyPlaceholders(text, replacements));
            for (const [target, patch] of patches) {
                if (target === rel) {
                    const json = JSON.parse(text);
                    patch(json, details);
                    text = JSON.stringify(json, null, 4) + '\n';
                }
            }
            content = Buffer.from(text);
        }
        out.set(projectPath(rel, details.slug), content);
    }
    applyLocales(out, details.locales);
    return out;
}

export async function writeProjectFile(projectDir, rel, content) {
    const abs = path.join(projectDir, rel);
    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    await fs.promises.writeFile(abs, content);
    if (rel.endsWith('.sh')) {
        await fs.promises.chmod(abs, 0o755);
    }
}
