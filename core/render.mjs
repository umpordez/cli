import fs from 'node:fs';
import path from 'node:path';
import {
    includesForComponents, rootFilesForComponents
} from './components.mjs';
import { buildReplacements } from './template-variables.mjs';
import { applyLocales } from './languages.mjs';
import { docFlags } from './flags.mjs';
import { LAYERS } from './layers.mjs';

const TEMPLATE_DIR = path.join(import.meta.dirname, '..', 'template');
const LAYERS_DIR = '_layers';

const BINARY_EXTENSIONS = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg',
    '.woff', '.woff2', '.ttf', '.eot', '.otf',
    '.zip', '.tar', '.gz', '.br',
    '.pdf', '.mp3', '.mp4', '.webm', '.ogg'
]);

const IGNORED_FILES = new Set([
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
        if (IGNORED_FILES.has(entry.name)) {
            continue;
        }
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (!entry.isDirectory()) {
            out.set(rel, path.join(root, rel));
            continue;
        }
        for (const [inside, abs] of await listFiles(root, rel)) {
            out.set(inside, abs);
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
    return Object.entries(replacements).reduce(
        (text, [key, value]) => text.replaceAll(key, () => value), content
    );
}

const CONDITION_BLOCKS = [
    [/\.md$/, /^[ ]*<!-- if (.+?) -->\n([^]*?)^[ ]*<!-- end -->\n/gm],
    [
        /\.(conf|service|sh|sample)$/,
        /^[ ]*#: if (.+)\n([^]*?)^[ ]*#: end\n/gm
    ],
    [/\.[jt]sx?$/, /^[ ]*\/\/: if (.+)\n([^]*?)^[ ]*\/\/: end\n/gm]
];

const CONDITION_LINE = /^(.*\S) +<!-- if (.+?) -->(.*)\n/gm;

function isTrue(rel, condition, flags) {
    return condition.trim().split(' ').every(word => {
        const name = word.replace('!', '');
        if (!Object.hasOwn(flags, name)) {
            throw new Error(`Unknown flag in ${rel}: ${name}`);
        }
        return flags[name] !== word.startsWith('!');
    });
}

function applyConditions(rel, text, flags) {
    const [, block] = CONDITION_BLOCKS.find(([files]) => files.test(rel)) ?? [];
    if (!block) {
        return text;
    }
    const out = text.replace(
        block,
        (_, condition, body) => isTrue(rel, condition, flags) ? body : ''
    );
    const lines = !rel.endsWith('.md') ? out : out.replace(
        CONDITION_LINE,
        (_, start, condition, end) => isTrue(rel, condition, flags)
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

function patched(text, patches, details) {
    if (!patches.length) {
        return text;
    }
    const json = JSON.parse(text);
    for (const patch of patches) {
        patch(json, details);
    }
    return `${JSON.stringify(json, null, 4)}\n`;
}

class TemplateRender {
    constructor(details, all) {
        this.details = details;
        this.all = all;
        this.base = new Map([...all].filter(([rel]) =>
            !rel.startsWith(`${LAYERS_DIR}/`)
            && shipsWithComponents(rel, details.components)));
        this.sources = new Map(this.base);
        this.patches = [];
        this.replacements = buildReplacements(details);
        this.flags = docFlags(details);
    }

    async run() {
        for (const layer of LAYERS.filter(l => l.when(this.details))) {
            this.exclude(layer);
            this.include(layer);
            this.takeFilesOf(layer);
            this.patches.push(...Object.entries(layer.patch ?? {}));
        }
        const out = new Map();
        for (const [rel, abs] of this.sources) {
            out.set(
                projectPath(rel, this.details.slug),
                await this.render(rel, abs)
            );
        }
        applyLocales(out, this.details.locales);
        return out;
    }

    exclude({ exclude = [] }) {
        const targets = typeof exclude === 'function'
            ? exclude(this.details)
            : exclude;
        for (const rel of [...this.sources.keys()]) {
            if (targets.some(target => isUnder(rel, target))) {
                this.sources.delete(rel);
            }
        }
    }

    include({ include = [], reuse = [] }) {
        for (const rel of include) {
            this.sources.set(rel, this.base.get(rel));
        }
        for (const { from, to, paths } of [reuse].flat()) {
            for (const rel of paths) {
                this.sources.set(
                    `${to}/${rel}`, this.all.get(`${from}/${rel}`)
                );
            }
        }
    }

    takeFilesOf({ name }) {
        const prefix = `${LAYERS_DIR}/${name}/`;
        for (const [rel, abs] of this.all) {
            if (rel.startsWith(prefix)) {
                this.sources.set(rel.slice(prefix.length), abs);
            }
        }
    }

    async render(rel, abs) {
        const content = await fs.promises.readFile(abs);
        if (isBinary(abs)) {
            return content;
        }
        const text = applyPlaceholders(
            applyConditions(rel, content.toString('utf8'), this.flags),
            this.replacements
        );
        const patches = this.patches
            .filter(([target]) => target === rel)
            .map(([, patch]) => patch);
        return Buffer.from(
            patched(closeGaps(rel, text), patches, this.details)
        );
    }
}

export async function renderTemplate(details) {
    return new TemplateRender(details, await listFiles(TEMPLATE_DIR)).run();
}
