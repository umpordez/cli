/**
 * The single template renderer. `create`, `update` and `add` all call
 * renderTemplate(details), so "what a project should contain" has one
 * definition and the commands can't drift apart.
 */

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
const TEMPLATE_DIR = path.join(__dirname, 'template');
const LAYERS_DIR = '_layers';

const BINARY_EXTENSIONS = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg',
    '.woff', '.woff2', '.ttf', '.eot', '.otf',
    '.zip', '.tar', '.gz', '.br',
    '.pdf', '.mp3', '.mp4', '.webm', '.ogg'
]);

// Never part of the template, even if present on a dev machine.
const IGNORED = new Set([
    '.DS_Store', 'Thumbs.db', 'node_modules', 'settings.local.json'
]);

// Ship with every component combo. `gitignore` is dot-less because npm
// strips files literally named `.gitignore` from published tarballs.
const ALWAYS_DIRS = new Set(['.claude']);
const ALWAYS_FILES = new Set(['gitignore', '.editorconfig', '.nvmrc']);

export function isBinary(filePath) {
    return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

// Relative (posix) path → absolute path, for every file under `root`.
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

// Blocks by component. Markdown has them everywhere; nginx, systemd
// and shell files have them as comments of their own.
const BLOCKS = [
    [/\.md$/, /^[ ]*<!-- if (.+?) -->\n([^]*?)^[ ]*<!-- end -->\n/gm],
    [/\.(conf|service|sh)$/, /^[ ]*#: if (.+)\n([^]*?)^[ ]*#: end\n/gm]
];

/**
 * A file only talks about what the project has:
 *
 *   <!-- if server !admin -->   every flag must hold (docFlags)
 *   ...
 *   <!-- end -->
 *
 * In `.conf`, `.service` and `.sh` the two lines are `#: if server
 * !admin` and `#: end`. Blocks don't nest.
 */
function applyConditions(rel, text, flags) {
    const [, block] = BLOCKS.find(([files]) => files.test(rel)) ?? [];
    if (!block || !block.test(text)) {
        return text;
    }
    block.lastIndex = 0;
    return text.replace(
        block,
        (_, condition, body) => condition.trim().split(' ').every(word => {
            const name = word.replace('!', '');
            if (!Object.hasOwn(flags, name)) {
                throw new Error(`Unknown flag in ${rel}: ${name}`);
            }
            return flags[name] !== word.startsWith('!');
        }) ? body : ''
    ).replace(/\n{3,}/g, '\n\n');
}

// Template path → path inside the generated project.
function projectPath(rel, slug) {
    const out = rel.replaceAll('{{PROJECT_SLUG}}', slug);
    return path.posix.basename(out) === 'gitignore'
        ? path.posix.join(path.posix.dirname(out), '.gitignore')
        : out;
}

/**
 * Render the template for a project.
 *
 * @param {object} details - from resolveDetails() or a manifest
 * @returns {Promise<Map<string, Buffer>>} project path → content
 */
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
        const { from, to, paths = [] } = layer.reuse ?? {};
        for (const rel of paths) {
            sources.set(`${to}/${rel}`, all.get(`${from}/${rel}`));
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
            text = applyPlaceholders(text, replacements);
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

/** Write one rendered file; shell scripts come out executable. */
export async function writeProjectFile(projectDir, rel, content) {
    const abs = path.join(projectDir, rel);
    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    await fs.promises.writeFile(abs, content);
    if (rel.endsWith('.sh')) {
        await fs.promises.chmod(abs, 0o755);
    }
}
