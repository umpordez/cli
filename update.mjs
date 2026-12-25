import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
    STORE_DOC,
    componentsForPreset,
    wantsAppLanding
} from './template-variables.mjs';
import {
    renderTemplate,
    writeProjectFile,
    isBinary
} from './render.mjs';
import { DEFAULT_LOCALES } from './languages.mjs';
import { hasMcpApp, hasMcpServer, isLocalWeb } from './layers.mjs';
import { brandFiles, generateBrand } from './brand.mjs';
import { linkSkills } from './skills.mjs';
import { cyan, dim, green, red, yellow } from './colors.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = '.umpordez/manifest.json';

export function detailsFromManifest(manifest) {
    const { details, preset } = manifest;
    return {
        serverUser: 'ubuntu',
        nodePath: '/usr/bin/node',
        buildsRepo: '',
        buildsDir: '../builds',
        prodSitePort: '',
        prodApiPort: '',
        prodSiteApiPort: '',
        prodMcpPort: '',
        defaultTheme: 'light',
        brandStyle: 'monogram',
        brandMark: '',
        ...withoutSecrets(details),
        locales: details.locales ?? DEFAULT_LOCALES,
        components: details.components ?? componentsForPreset(preset),
        appLanding: wantsAppLanding(details, preset)
    };
}

const NEVER_OVERWRITE = new Set([
    'server/.env',
    'ui/site/.env',
    'mcp/.env',
    'mcp/package-lock.json',
    'package-lock.json',
    'server/package-lock.json',
    'ui/admin/package-lock.json',
    'ui/site/package-lock.json'
]);

const MOVED = {
    'scripts/generate-icons.sh': 'scripts/brand.sh',
    'mobile/{{PROJECT_SLUG}}/CHANGELOG.md': 'CHANGELOG.md',
    'docs/store.md': 'STORE.md',
    'mobile/{{PROJECT_SLUG}}/docs/store-listing.md': 'STORE.md',
    'docs/product.md': 'ROADMAP.md'
};

const MCP_EXAMPLES = ['count_words', 'find_notes', 'read_note'];
const MCP_ONLY_MOVED = {
    'mcp/.env.sample': 'server/.env.sample',
    'mcp/package.json': 'server/package.json',
    'mcp/tsconfig.json': 'server/tsconfig.json',
    'mcp/tsconfig.build.json': 'server/tsconfig.build.json',
    'mcp/eslint.config.js': 'server/eslint.config.js',
    'mcp/bin/{{PROJECT_SLUG}}-mcp.cjs': 'server/bin/{{PROJECT_SLUG}}-mcp.cjs',
    'mcp/notes/welcome.txt': 'server/notes/welcome.txt',
    'mcp/src/main.ts': 'server/apps/mcp/app.ts',
    ...Object.fromEntries([
        'auth', 'config', 'registry', 'untrusted', 'tools/kit',
        'prompts/summarize-note', 'resources/notes-index'
    ].map(name => [`mcp/src/${name}.ts`, `server/apps/mcp/${name}.ts`])),
    'mcp/src/services/notes.ts': 'server/core/notes.ts',
    'mcp/src/tools/testing.ts': 'server/tests/mcp/helpers.ts',
    ...Object.fromEntries(MCP_EXAMPLES.flatMap(name => {
        const file = name.replaceAll('_', '-');
        return [
            [`mcp/src/tools/${name}/tool.ts`,
                `server/apps/mcp/tools/${file}.ts`],
            [`mcp/src/tools/${name}/tool.test.ts`,
                `server/tests/mcp/${file}.test.ts`]
        ];
    })),
    ...Object.fromEntries(['config', 'e2e', 'http', 'oauth', 'tunnel'].map(
        name => [`mcp/tests/${name}.test.ts`,
            `server/tests/mcp/${name}.test.ts`]
    ))
};
const LOCAL_WEB_MOVED = {
    'server/app.ts': 'server/apps/api/app.ts',
    'server/routes/items.ts': 'server/apps/api/routes/items.ts',
    'server/http.ts': 'server/apps/shared/http.ts',
    'server/request-logger.ts':
        'server/apps/shared/middlewares/request-logger.ts',
    ...Object.fromEntries([
        'config', 'db', 'env', 'errors', 'models/items', 'models/worker-runs'
    ].map(name => [`server/${name}.ts`, `server/core/${name}.ts`])),
    'server/tools.ts': 'server/apps/mcp/tools.ts',
    ...Object.fromEntries([
        'mcp/app', 'mcp/env', 'mcp/extra', 'mcp/http', 'mcp/prompts',
        'mcp/routes', 'mcp/tunnel', 'worker/app', 'worker/client',
        'worker/env', 'worker/extra', 'worker/lock', 'worker/routes',
        'worker/runner', 'worker/task'
    ].map(name => [`server/${name}.ts`, `server/apps/${name}.ts`]))
};
const isMcpAlone = details => hasMcpServer(details) && !hasMcpApp(details);

async function moveMcpEnv(projectDir) {
    const [from, to] = ['mcp/.env', 'server/.env']
        .map(rel => path.join(projectDir, rel));
    if (!fs.existsSync(from) || fs.existsSync(to)) {
        return;
    }
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.rename(from, to);
    console.log(cyan('  →') + ' mcp/.env → server/.env');
    await pruneEmptyDirs(projectDir, ['mcp/.env']);
}

const FILLED_IN_BY_THE_PROJECT = new Set([
    'CHANGELOG.md', 'ROADMAP.md', STORE_DOC
]);

async function applyMoves(projectDir, hashes, template, details) {
    const { slug } = details;
    const moved = [];
    for (const [from, to] of Object.entries({
        ...MOVED,
        ...isMcpAlone(details) ? MCP_ONLY_MOVED : {},
        ...isLocalWeb(details) ? LOCAL_WEB_MOVED : {}
    })) {
        const oldRel = from.replaceAll('{{PROJECT_SLUG}}', slug);
        const newRel = to.replaceAll('{{PROJECT_SLUG}}', slug);
        if (!hashes[oldRel] || hashes[newRel] || !template.has(newRel)
            || template.has(oldRel)) {
            continue;
        }
        const oldAbs = path.join(projectDir, oldRel);
        const newAbs = path.join(projectDir, newRel);
        if (fs.existsSync(newAbs)) {
            continue;
        }
        hashes[newRel] = hashes[oldRel];
        delete hashes[oldRel];
        if (!fs.existsSync(oldAbs)) {
            continue;
        }
        await fs.promises.mkdir(path.dirname(newAbs), { recursive: true });
        await fs.promises.rename(oldAbs, newAbs);
        console.log(cyan('  →') + ` ${oldRel} → ${newRel}`);
        moved.push(oldRel);
    }
    return moved;
}

async function pruneEmptyDirs(projectDir, rels) {
    for (const rel of rels) {
        let dir = path.dirname(rel);
        while (dir !== '.') {
            const abs = path.join(projectDir, dir);
            const left = fs.existsSync(abs)
                ? (await fs.promises.readdir(abs))
                    .filter(name => name !== '.DS_Store')
                : null;
            if (!left || left.length) {
                break;
            }
            await fs.promises.rm(abs, { recursive: true });
            dir = path.dirname(dir);
        }
    }
}

function sha256(buf) {
    return crypto.createHash('sha256').update(buf).digest('hex');
}

export function readManifest(projectDir) {
    const p = path.join(projectDir, MANIFEST_PATH);
    if (!fs.existsSync(p)) {
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (err) {
        throw new Error(
            `manifest at ${p} is corrupt: ${err.message}`
        );
    }
}

const NEVER_SAVED = [
    'jwtTokenSecret',
    'contentSecret',
    'dbPassword',
    'adminPassword',
    'outputDir'
];

function withoutSecrets(details) {
    return Object.fromEntries(
        Object.entries(details ?? {})
            .filter(([key]) => !NEVER_SAVED.includes(key))
    );
}

export function findProject(from) {
    let dir = path.resolve(from);
    while (!readManifest(dir)) {
        const parent = path.dirname(dir);
        if (parent === dir) {
            return null;
        }
        dir = parent;
    }
    return dir;
}

export async function writeManifest(projectDir, manifest) {
    manifest = {
        ...manifest,
        details: withoutSecrets(manifest.details)
    };
    const dir = path.join(projectDir, '.umpordez');
    if (!fs.existsSync(dir)) {
        await fs.promises.mkdir(dir, { recursive: true });
    }
    await fs.promises.writeFile(
        path.join(projectDir, MANIFEST_PATH),
        JSON.stringify(manifest, null, 2) + '\n',
        'utf8'
    );
}

export async function saveDetails(projectDir, details) {
    const manifest = readManifest(projectDir);
    await writeManifest(projectDir, {
        ...manifest, details: { ...manifest.details, ...details }
    });
}

function prompt(question) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    return new Promise(resolve => {
        rl.question(question, ans => {
            rl.close();
            resolve(ans.trim());
        });
    });
}

function previewDiff(rel, projectBuf, templateBuf) {
    if (isBinary(rel)) {
        console.log(dim(`  (binary file, diff omitted)`));
        return;
    }
    const a = projectBuf.toString('utf8').split('\n');
    const b = templateBuf.toString('utf8').split('\n');
    const max = Math.max(a.length, b.length);
    let shown = 0;
    for (let i = 0; i < max && shown < 20; i++) {
        if (a[i] === b[i]) {
            continue;
        }
        if (a[i] !== undefined) {
            console.log(red(`  - ${a[i]}`));
            shown++;
        }
        if (b[i] !== undefined) {
            console.log(green(`  + ${b[i]}`));
            shown++;
        }
    }
    if (shown === 0) {
        console.log(dim('  (no line-level changes, likely whitespace)'));
    } else if (shown >= 20) {
        console.log(dim('  ... (truncated)'));
    }
}

async function askPerFile(rel, projectBuf, templateBuf, mode) {
    console.log('');
    console.log(yellow(`  ${rel}`) + dim(` (${mode})`));
    previewDiff(rel, projectBuf, templateBuf);
    const ans = await prompt(
        '  override? [y/N/d=show full diff/a=accept all] '
    );
    const lower = ans.toLowerCase();
    if (lower === 'd') {
        console.log('');
        console.log(projectBuf.toString('utf8'));
        console.log(dim('  --- vs ---'));
        console.log(templateBuf.toString('utf8'));
        console.log('');
        return askPerFile(rel, projectBuf, templateBuf, mode);
    }
    if (lower === 'a') {
        return 'accept-all';
    }
    if (lower === 'y') {
        return 'override';
    }
    return 'skip';
}

function hashOf(projectDir, rel) {
    const abs = path.join(projectDir, rel);
    return fs.existsSync(abs) ? sha256(fs.readFileSync(abs)) : null;
}

export function brandState(projectDir, details, recorded = {}) {
    const state = { missing: [], ours: [], theirs: [] };
    for (const rel of brandFiles(details)) {
        const hash = hashOf(projectDir, rel);
        if (!hash) {
            state.missing.push(rel);
        } else if (hash === recorded[rel]) {
            state.ours.push(rel);
        } else {
            state.theirs.push(rel);
        }
    }
    return state;
}

async function drawBrand(projectDir, details, recorded = {}, redraw) {
    const { missing, ours, theirs } = brandState(
        projectDir, details, recorded
    );
    const left = redraw === 'all' ? [] : theirs;
    const wanted = redraw
        ? brandFiles(details).filter(rel => !left.includes(rel))
        : missing;
    const before = Object.fromEntries(
        wanted.map(rel => [rel, hashOf(projectDir, rel)])
    );
    const hashes = Object.fromEntries(
        ours.map(rel => [rel, recorded[rel]])
    );
    const fresh = {};
    if (wanted.length) {
        console.log(
            green('  ↺') + ' drawing the brand '
            + dim(`(${wanted.length} files)`)
        );
        const written = await generateBrand({
            projectDir, details, only: wanted, handMade: left
        });
        for (const rel of written) {
            fresh[rel] = hashOf(projectDir, rel);
        }
    }
    return {
        fresh,
        hashes: { ...hashes, ...fresh },
        changed: wanted.filter(rel => fresh[rel] !== before[rel]),
        left
    };
}

export async function updateProject(projectDirArg, opts = {}) {
    const projectDir = path.resolve(projectDirArg);
    if (!fs.existsSync(projectDir)) {
        console.log(red(`Path not found: ${projectDir}`));
        process.exit(1);
    }

    const manifest = readManifest(projectDir);
    if (!manifest) {
        console.log(red(
            `No .umpordez/manifest.json in ${projectDir}.`
        ));
        console.log(dim(
            '  Update needs the manifest written at scaffold time '
            + 'to know which files\n  are user-edited vs untouched. '
            + 'If this project predates the manifest,\n  '
            + 'the safest path is to scaffold a fresh project + '
            + 'merge by hand.'
        ));
        process.exit(1);
    }

    if (!manifest.details || !manifest.files) {
        console.log(red('Manifest is missing required fields.'));
        process.exit(1);
    }
    const oldHashes = { ...manifest.files };
    const hadMcpPackage = !!oldHashes['mcp/package.json'];
    const details = opts.details ?? detailsFromManifest(manifest);
    const hadFlatServer = isLocalWeb(details)
        && !!oldHashes['server/app.ts'];

    console.log('');
    console.log(green('  Updating ') + cyan(projectDir));
    console.log(dim(
        `  manifest: ${manifest.templateVersion ?? '?'} `
        + `→ template: ${getCurrentTemplateVersion()}`
    ));
    console.log('');

    const template = await renderTemplate(details);
    const newHashes = {};
    const moved = await applyMoves(
        projectDir, oldHashes, template, details
    );

    let acceptAll = !!opts.yes;
    let added = 0;
    let updated = 0;
    let asked = 0;
    let skipped = 0;
    const kept = [];

    for (const [rel, templateBuf] of template) {
        const projAbs = path.join(projectDir, rel);
        const templateHash = sha256(templateBuf);
        newHashes[rel] = templateHash;

        if (NEVER_OVERWRITE.has(rel)) {
            if (!fs.existsSync(projAbs)) {
                await writeProjectFile(projectDir, rel, templateBuf);
                console.log(green('  +') + ` ${rel} ` + dim('(seed)'));
                added++;
            }
            continue;
        }

        const oldHash = oldHashes[rel];

        if (!fs.existsSync(projAbs)) {
            if (oldHash) {
                console.log(dim(`  = ${rel} (deleted by you, kept out)`));
                skipped++;
                continue;
            }
            await writeProjectFile(projectDir, rel, templateBuf);
            console.log(green('  +') + ` ${rel} ` + dim('(new)'));
            added++;
            continue;
        }

        const projBuf = await fs.promises.readFile(projAbs);
        const projHash = sha256(projBuf);

        if (projHash === templateHash) {
            skipped++;
            continue;
        }

        if (oldHash && projHash === oldHash) {
            await writeProjectFile(projectDir, rel, templateBuf);
            console.log(green('  ↑') + ` ${rel} ` + dim('(auto)'));
            updated++;
            continue;
        }

        if (oldHash === templateHash
            || FILLED_IN_BY_THE_PROJECT.has(rel)) {
            skipped++;
            continue;
        }

        let decision;
        if (opts.keepEdited || (acceptAll && !oldHash)) {
            decision = 'skip';
        } else if (acceptAll) {
            decision = 'override';
        } else {
            decision = await askPerFile(
                rel, projBuf, templateBuf,
                oldHash ? 'user-edited' : 'not created by umpordez'
            );
        }

        if (decision !== 'skip') {
            acceptAll ||= decision === 'accept-all';
            await writeProjectFile(projectDir, rel, templateBuf);
            console.log(green('  ↑') + ` ${rel} ` + dim('(override)'));
            updated++;
            continue;
        }
        kept.push(rel);
        console.log(dim('  =') + ` ${rel} ` + dim('(kept user)'));
        asked++;
        skipped++;
    }

    const removed = [];
    const dropped = [];
    const drawn = brandFiles(details);
    for (const rel of Object.keys(oldHashes)) {
        if (template.has(rel)) {
            continue;
        }
        const projAbs = path.join(projectDir, rel);
        if (!fs.existsSync(projAbs)) {
            continue;
        }

        if (drawn.includes(rel)) {
            newHashes[rel] = oldHashes[rel];
            continue;
        }

        const projBuf = await fs.promises.readFile(projAbs);
        const projHash = sha256(projBuf);
        if (projHash === oldHashes[rel]) {
            await fs.promises.rm(projAbs);
            console.log(red('  −') + ` ${rel} ` + dim('(removed)'));
            removed.push(rel);
        } else {
            console.log(
                dim('  =') + ` ${rel} ` + dim('(kept; template dropped)')
            );
            dropped.push(rel);
        }
    }

    await pruneEmptyDirs(projectDir, [...moved, ...removed]);
    linkSkills(projectDir);
    if (dropped.length) {
        console.log('');
        console.log(yellow(
            '  The template no longer ships these, and you had edited '
            + 'them.'
        ));
        console.log(dim(
            '  They stay as they are and are yours from now on: '
            + 'keep, move or delete them.'
        ));
        for (const rel of dropped) {
            console.log(dim(`    ${rel}`));
        }
    }

    if (hadFlatServer) {
        console.log('');
        console.log(yellow(
            '  server/ is core/ and apps/ now: api, shared, mcp and worker.'
        ));
        console.log(dim(
            '  A route of yours moves by hand to server/apps/api/routes/ '
            + 'and a model to\n  server/core/models/. They, and what you '
            + 'had edited, still import from the old\n  places: #core/, '
            + '#shared/ (server/apps/shared/) and #contract/ (shared/). '
            + 'npm run\n  typecheck lists them.'
        ));
    }

    if (hadMcpPackage && isMcpAlone(details)) {
        await moveMcpEnv(projectDir);
        console.log('');
        console.log(yellow(
            '  The MCP server lives in server/ now: core/ and apps/mcp/.'
        ));
        console.log(dim(
            '  A tool of yours in mcp/src/tools/ moves by hand to '
            + 'server/apps/mcp/tools/,\n  and a file you had edited still '
            + 'imports from the old places.\n  Then: npm install, npm run '
            + 'build and npm link in server/, and an AI app that\n  runs '
            + 'the file by its path needs the new one. mcp/ can go once '
            + 'nothing of\n  yours is left in it.'
        ));
    }

    if (hadMcpPackage && hasMcpApp(details)) {
        console.log('');
        console.log(yellow(
            '  The MCP server is an app of the server now: '
            + 'server/apps/mcp/.'
        ));
        console.log(dim(
            '  A tool of yours in mcp/ moves by hand to '
            + 'server/apps/mcp/tools/.\n  Each person has a token of '
            + 'their own: the shared token, OAuth and the\n  command '
            + 'are gone. Then: npm install and npm run migrate:latest '
            + 'in server/.'
        ));
    }

    const brand = await drawBrand(
        projectDir, details, manifest.brand, opts.redraw
    );
    Object.assign(newHashes, brand.fresh);

    await writeManifest(projectDir, {
        templateVersion: getCurrentTemplateVersion(),
        generatedAt: manifest.generatedAt,
        updatedAt: new Date().toISOString(),
        preset: opts.preset ?? manifest.preset,
        details,
        files: newHashes,
        brand: brand.hashes
    });

    console.log('');
    console.log(green('  Update complete.'));
    console.log(dim(
        `  added=${added} updated=${updated} skipped=${skipped} `
        + `asked=${asked} removed=${removed.length} moved=${moved.length}`
    ));
    console.log('');
    return { kept, removed, dropped, brand };
}

export const kitVersion = () => getCurrentTemplateVersion();

function getCurrentTemplateVersion() {
    const pkgPath = path.join(__dirname, 'package.json');
    return JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version;
}

export async function writeInitialManifest({
    projectDir,
    preset,
    details,
    files,
    brand = []
}) {
    const hashes = {};
    for (const rel of files) {
        hashes[rel] = sha256(
            await fs.promises.readFile(path.join(projectDir, rel))
        );
    }
    await writeManifest(projectDir, {
        templateVersion: getCurrentTemplateVersion(),
        generatedAt: new Date().toISOString(),
        preset,
        details,
        files: hashes,
        brand: Object.fromEntries(brand.map(rel => [rel, hashes[rel]]))
    });
}
