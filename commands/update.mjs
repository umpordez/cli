import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { STORE_DOC } from '../core/template-variables.mjs';
import {
    renderTemplate,
    writeProjectFile,
    isBinary
} from '../core/render.mjs';
import { hasMcpApp, isLocalWeb } from '../core/layers.mjs';
import {
    detailsFromManifest, kitVersion, readManifest, writeManifest
} from '../core/manifest.mjs';
import {
    BASE_MODEL_WAS, SCRIPTS_MOVED, applyMoves, isMcpAlone, movesFor
} from '../core/moves.mjs';
import { brandFiles, generateBrand } from '../brand/brand.mjs';
import { cyan, dim, green, red, yellow } from '../core/colors.mjs';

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

function importersOfOldBaseModel(projectDir) {
    const core = path.join(projectDir, 'server/core');
    return fs.readdirSync(core, { recursive: true })
        .filter(rel => rel.endsWith('.ts'))
        .filter(rel => /['"][./#\w]*\/base\.js['"]/.test(
            fs.readFileSync(path.join(core, rel), 'utf8')
        ))
        .map(rel => `server/core/${rel}`)
        .sort();
}

const FILLED_IN_BY_THE_PROJECT = new Set([
    'CHANGELOG.md', 'ROADMAP.md', STORE_DOC
]);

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
    const hadFlatScripts = Object.keys(SCRIPTS_MOVED)
        .some(rel => oldHashes[rel]);

    console.log('');
    console.log(green('  Updating ') + cyan(projectDir));
    console.log(dim(
        `  manifest: ${manifest.templateVersion ?? '?'} `
        + `→ template: ${kitVersion()}`
    ));
    console.log('');

    const template = await renderTemplate(details);
    const newHashes = {};
    const moved = await applyMoves(
        projectDir, oldHashes, template, movesFor(details)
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

    if (hadFlatScripts) {
        console.log('');
        console.log(yellow('  scripts/ has a folder for each subject now.'));
        console.log(dim(
            '  umpordez run lists them, and runs one by its name as '
            + 'before. A path you wrote\n  somewhere (a cron, a CI, a '
            + 'script of yours) needs the folder: a deploy is\n  '
            + './scripts/deploy/deploy.sh. In a script you had edited, '
            + 'the root of the\n  project is one more folder up.'
        ));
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

    const importers = moved.includes(BASE_MODEL_WAS)
        ? importersOfOldBaseModel(projectDir)
        : [];
    if (importers.length) {
        console.log('');
        console.log(yellow(
            '  BaseModel is in server/core/models/base-model.ts now.'
        ));
        console.log(dim(
            '  These are yours and still import base.js. Change it to '
            + 'base-model.js:'
        ));
        for (const rel of importers) {
            console.log(dim(`    ${rel}`));
        }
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
        templateVersion: kitVersion(),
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
    return { kept, removed, dropped, importers, brand };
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
        templateVersion: kitVersion(),
        generatedAt: new Date().toISOString(),
        preset,
        details,
        files: hashes,
        brand: Object.fromEntries(brand.map(rel => [rel, hashes[rel]]))
    });
}
