import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
    STORE_DOC,
    buildReplacements,
    componentsForPreset,
    wantsAppLanding
} from './template-variables.mjs';
import {
    renderTemplate,
    writeProjectFile,
    isBinary
} from './render.mjs';
import { DEFAULT_LOCALES } from './languages.mjs';
import {
    ICON_TARGETS,
    SITE_IMAGES,
    SITE_IMAGE_DIR,
    generateIcons,
    generateSiteImages
} from './icons.mjs';
import { cyan, dim, green, red, yellow } from './colors.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = '.umpordez/manifest.json';

export function detailsFromManifest(manifest) {
    const { details, preset } = manifest;
    return {
        serverUser: 'ubuntu',
        nodePath: '/usr/bin/node',
        buildsRepo: '',
        prodSitePort: '',
        prodApiPort: '',
        prodSiteApiPort: '',
        prodMcpPort: '',
        ...details,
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

function isGeneratedAsset(rel) {
    if (SITE_IMAGES.some(name => rel === `${SITE_IMAGE_DIR}/${name}`)) {
        return true;
    }
    if (!rel.startsWith('mobile/')) {
        return false;
    }
    const tail = rel.split('/').slice(2).join('/');
    return ICON_TARGETS.some(t => tail === `assets/${t.name}`);
}

const MOVED = {
    'mobile/{{PROJECT_SLUG}}/CHANGELOG.md': 'CHANGELOG.md',
    'docs/store.md': 'STORE.md',
    'mobile/{{PROJECT_SLUG}}/docs/store-listing.md': 'STORE.md',
    'docs/product.md': 'ROADMAP.md'
};

const FILLED_IN_BY_THE_PROJECT = new Set([
    'CHANGELOG.md', 'ROADMAP.md', STORE_DOC
]);

async function applyMoves(projectDir, hashes, template, slug) {
    const moved = [];
    for (const [from, to] of Object.entries(MOVED)) {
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

function withoutUnusedSecrets(details) {
    const c = details?.components ?? {};
    const appUsesThem = !!c.mobile && details.mobileStarter !== 'local';
    if (c.server || appUsesThem) {
        return details;
    }
    const { contentSecret, jwtTokenSecret, ...rest } = details ?? {};
    void contentSecret;
    void jwtTokenSecret;
    return rest;
}

async function writeManifest(projectDir, manifest) {
    manifest = {
        ...manifest,
        details: withoutUnusedSecrets(manifest.details)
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
        console.log(dim(`  (binary file — diff omitted)`));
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
        console.log(dim('  (no line-level changes — likely whitespace)'));
    } else if (shown >= 20) {
        console.log(dim('  ... (truncated)'));
    }
}

async function askPerFile(rel, projectBuf, templateBuf, mode) {
    console.log('');
    console.log(yellow(`  ${rel}`) + dim(` — ${mode}`));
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
    const details = opts.details ?? detailsFromManifest(manifest);

    console.log('');
    console.log(green('  Updating ') + cyan(projectDir));
    console.log(dim(
        `  manifest: ${manifest.templateVersion ?? '?'} `
        + `→ template: ${getCurrentTemplateVersion()}`
    ));
    console.log('');

    const minted = buildReplacements(details);
    details.contentSecret ??= minted['{{CONTENT_SECRET}}'];
    details.jwtTokenSecret ??= minted['{{JWT_TOKEN_SECRET}}'];
    const template = await renderTemplate(details);
    const newHashes = {};
    const moved = await applyMoves(
        projectDir, oldHashes, template, details.slug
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
    for (const rel of Object.keys(oldHashes)) {
        if (template.has(rel)) {
            continue;
        }
        const projAbs = path.join(projectDir, rel);
        if (!fs.existsSync(projAbs)) {
            continue;
        }

        if (isGeneratedAsset(rel)) {
            const projBuf = await fs.promises.readFile(projAbs);
            newHashes[rel] = sha256(projBuf);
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

    const mobileSlug = details.slug;
    const mobileAssets = path.join(
        projectDir, 'mobile', mobileSlug, 'assets'
    );
    if (fs.existsSync(path.join(projectDir, 'mobile', mobileSlug))) {
        const missing = ICON_TARGETS.some(t =>
            !fs.existsSync(path.join(mobileAssets, t.name))
        );
        if (missing) {
            console.log(
                green('  ↺')
                + ' regenerating mobile icons '
                + dim('(missing from assets/)')
            );
            await generateIcons({
                outDir: mobileAssets,
                primaryColor: details.primaryColor,
                letter: details.name.charAt(0).toUpperCase()
            });
            for (const t of ICON_TARGETS) {
                const abs = path.join(mobileAssets, t.name);
                const rel = path.relative(projectDir, abs);
                newHashes[rel] = sha256(
                    await fs.promises.readFile(abs)
                );
            }
        }
    }

    const siteImages = path.join(projectDir, SITE_IMAGE_DIR);
    const missingImages = SITE_IMAGES.filter(name =>
        !fs.existsSync(path.join(siteImages, name)));
    if (details.components.site && missingImages.length) {
        console.log(
            green('  ↺') + ' drawing the site images '
            + dim(`(missing from ${SITE_IMAGE_DIR}/)`)
        );
        const images = await generateSiteImages({
            outDir: siteImages,
            primaryColor: details.primaryColor,
            name: details.name,
            only: missingImages
        });
        for (const abs of images) {
            newHashes[path.relative(projectDir, abs)] = sha256(
                await fs.promises.readFile(abs)
            );
        }
    }

    await writeManifest(projectDir, {
        templateVersion: getCurrentTemplateVersion(),
        generatedAt: manifest.generatedAt,
        updatedAt: new Date().toISOString(),
        preset: opts.preset ?? manifest.preset,
        details,
        files: newHashes
    });

    console.log('');
    console.log(green('  Update complete.'));
    console.log(dim(
        `  added=${added} updated=${updated} skipped=${skipped} `
        + `asked=${asked} removed=${removed.length} moved=${moved.length}`
    ));
    console.log('');
    return { kept, removed, dropped };
}

function getCurrentTemplateVersion() {
    const pkgPath = path.join(__dirname, 'package.json');
    try {
        return JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version;
    } catch {
        return 'unknown';
    }
}

export async function writeInitialManifest({
    projectDir,
    preset,
    details,
    files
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
        files: hashes
    });
}
