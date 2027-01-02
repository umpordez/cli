import fs from 'node:fs';
import path from 'node:path';

const CODE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const SKIPPED_FOLDERS = [
    'node_modules', 'build', 'dist', 'ios', 'android', '.git'
];
const SPECIFIER = /(?:from|import|require\()\s*['"]([^'"]+)['"]/g;

const FOLDER_OF_ALIAS = {
    '#root': [], '@': [], '#apps-shared': ['apps', 'shared']
};

const topOf = rel => rel.split('/')[0];
const isCode = rel => CODE_EXTENSIONS.includes(path.extname(rel));

export function withoutExtension(rel) {
    const extension = path.extname(rel);
    const bare = CODE_EXTENSIONS.includes(extension)
        ? rel.slice(0, -extension.length)
        : rel;
    return bare.endsWith('/index') ? bare.slice(0, -'/index'.length) : bare;
}

export function codeIn(projectDir, dir = '') {
    return fs.readdirSync(path.join(projectDir, dir), { withFileTypes: true })
        .flatMap(entry => {
            const rel = path.posix.join(dir, entry.name);
            if (entry.isDirectory()) {
                return SKIPPED_FOLDERS.includes(entry.name)
                    ? []
                    : codeIn(projectDir, rel);
            }
            return isCode(rel) ? [rel] : [];
        });
}

export class ProjectImports {
    constructor(projectDir) {
        this.imports = new Map(codeIn(projectDir).map(rel => {
            const code = fs.readFileSync(path.join(projectDir, rel), 'utf8');
            const specifiers = [...code.matchAll(SPECIFIER)]
                .map(([, specifier]) => specifier);
            return [rel, specifiers];
        }));
    }

    importersOf(target) {
        return [...this.imports.keys()]
            .filter(rel => rel !== target && this.reads(rel, target))
            .sort();
    }

    stillNeeded(leaving) {
        const gone = new Set(leaving);
        let needed;
        do {
            needed = [...gone].filter(target => isCode(target)
                && this.importersOf(target).some(rel => !gone.has(rel)));
            for (const rel of needed) {
                gone.delete(rel);
            }
        } while (needed.length);
        return leaving.filter(rel => !gone.has(rel));
    }

    reads(rel, target) {
        const wanted = withoutExtension(target);
        return this.imports.get(rel).some(specifier => {
            if (specifier.startsWith('.')) {
                return withoutExtension(path.posix.join(
                    path.posix.dirname(rel), specifier
                )) === wanted;
            }
            const [alias, ...rest] = withoutExtension(specifier).split('/');
            const folder = FOLDER_OF_ALIAS[alias] ?? [alias.slice(1)];
            return ['#', '@'].includes(alias[0]) && rest.length > 0
                && `/${wanted}`.endsWith(`/${[...folder, ...rest].join('/')}`)
                && [topOf(rel), 'shared'].includes(topOf(wanted));
        });
    }
}
