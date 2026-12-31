import fs from 'node:fs';
import path from 'node:path';
import { isLocalWeb } from '../flags.mjs';
import { sha256 } from '../project-files.mjs';
import { codeIn } from './imports.mjs';

const FILES = {
    '#root/dirname.js': '#core/dirname.js',
    '#root/extra.js': '#apps/extra.js',
    '#root/extras.js': '#apps/extras.js'
};
const FOLDERS = {
    '#contract': '#shared',
    '#shared': '#apps-shared',
    '#api': '#apps/api',
    '#mcp': '#apps/mcp',
    '#root': '#'
};
const SPECIFIER = /(?<=(?:from|import|import\()\s*(['"]))[^'"]+(?=\1)/g;
const CONFIGS = [
    'package.json', 'tsconfig.json', 'server/package.json',
    'server/tsconfig.json', 'ui/admin/tsconfig.json'
];
const LOCAL_WEB_UI = 'web/';

const asSource = spec => spec.replace(/\.js$/, '.ts');

function renamedAlias(spec) {
    const [alias, ...rest] = spec.split('/');
    const folder = Object.hasOwn(FOLDERS, alias) ? FOLDERS[alias] : null;
    if (folder === null) {
        return spec;
    }
    return FILES[spec]
        ?? (folder === '#' ? '#' : `${folder}/`) + rest.join('/');
}

function withoutOld(entries) {
    return Object.fromEntries(Object.entries(entries ?? {}).filter(([key]) =>
        !Object.hasOwn(FOLDERS, key.replace('/*', ''))));
}

export class RenamedImports {
    renamed = [];
    unread = [];

    constructor({ projectDir, template, details, had, moved }) {
        this.projectDir = projectDir;
        this.template = template;
        this.isLocalWeb = isLocalWeb(details);
        this.isOld = !!had['server/dirname.ts'];
        this.movedTo = moved;
        this.cameFrom = Object.fromEntries(
            Object.entries(moved).map(([from, to]) => [to, from])
        );
    }

    async run() {
        if (!this.isOld) {
            return;
        }
        for (const rel of this.ownFiles()) {
            await this.rewrite(rel, text => this.renameIn(rel, text));
        }
        for (const rel of CONFIGS.filter(rel => this.isOwn(rel))) {
            await this.rewrite(rel, text => this.addAliases(rel, text));
        }
    }

    ownFiles() {
        const files = codeIn(this.projectDir).filter(rel => this.isLocalWeb
            ? !rel.startsWith(LOCAL_WEB_UI)
            : rel.startsWith('server/'));
        return files.filter(rel => this.isOwn(rel));
    }

    isOwn(rel) {
        const abs = path.join(this.projectDir, rel);
        const theirs = this.template.get(rel);
        return fs.existsSync(abs)
            && (!theirs || sha256(theirs) !== sha256(fs.readFileSync(abs)));
    }

    async rewrite(rel, change) {
        const abs = path.join(this.projectDir, rel);
        const before = await fs.promises.readFile(abs, 'utf8');
        const after = change(before);
        if (after !== before) {
            await fs.promises.writeFile(abs, after);
            this.renamed.push(rel);
        }
    }

    renameIn(rel, text) {
        return text.replace(SPECIFIER, spec => spec.startsWith('.')
            ? this.renamedPath(rel, spec)
            : renamedAlias(spec));
    }

    renamedPath(rel, spec) {
        const cameFrom = this.cameFrom[rel] ?? rel;
        const target = path.posix.join(path.posix.dirname(cameFrom), spec);
        const movedTo = this.movedTo[asSource(target)];
        if (cameFrom === rel && !movedTo) {
            return spec;
        }
        const now = path.posix.relative(
            path.posix.dirname(rel),
            movedTo?.replace(/\.ts$/, '.js') ?? target
        );
        return now.startsWith('.') ? now : `./${now}`;
    }

    addAliases(rel, text) {
        const theirs = JSON.parse(this.template.get(rel));
        let mine;
        try {
            mine = JSON.parse(text);
        } catch {
            this.unread.push(rel);
            return text;
        }
        if (theirs.imports) {
            mine.imports = { ...withoutOld(mine.imports), ...theirs.imports };
        }
        if (theirs.compilerOptions?.paths) {
            mine.compilerOptions = {
                ...mine.compilerOptions,
                paths: {
                    ...withoutOld(mine.compilerOptions?.paths),
                    ...theirs.compilerOptions.paths
                }
            };
        }
        const indent = /^ +/m.exec(text)?.[0] ?? '    ';
        return `${JSON.stringify(mine, null, indent)}\n`;
    }
}
