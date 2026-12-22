/**
 * `umpordez update <path>` — re-apply the template against an
 * existing project and pull in everything the template added/changed
 * since the project was scaffolded.
 *
 * The hard part is "what counts as user-edited". We solved it by
 * writing a manifest at scaffold time:
 *
 *   .umpordez/manifest.json
 *     { templateVersion, preset, details, files: { path: sha256 } }
 *
 * The hash captures each file AFTER placeholder substitution — i.e.
 * exactly what the user got. On update we render the current
 * template with those same details, hash each file, and compare:
 *
 *   project missing template-file              → ADD
 *     (unless the manifest had it: the user deleted it → KEEP OUT)
 *   project file === manifest hash (untouched)
 *     and template hash !== manifest hash      → AUTO-UPDATE
 *   project file === template hash             → SKIP (already current)
 *   project file !== manifest hash (user-edited)
 *     and template hash === manifest hash      → KEEP (nothing new)
 *     and template hash !== manifest hash      → ASK (show diff)
 *   manifest has file template no longer ships → ASK (template removed)
 *   project has file not in manifest/template  → KEEP (user added)
 *
 * A file the template MOVED (see MOVED) is carried to its new path
 * first, edited or not, and then goes through the rules above; one
 * the user deleted stays out at the new path too. Folders a removal
 * or a move leaves empty go away.
 *
 * The manifest always records the TEMPLATE hash, also for files the
 * user chose to keep: recording the user's own hash would make the
 * next update mistake their edit for an untouched file.
 *
 * --yes answers every ASK with "override", except for files the
 * manifest never tracked — those may be the user's own.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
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

/**
 * Details of a generated project, normalized: manifests from older
 * CLI versions only recorded a preset name.
 */
export function detailsFromManifest(manifest) {
    const { details, preset } = manifest;
    return {
        // 1.14.1: who runs the services in production, and with what.
        serverUser: 'ubuntu',
        nodePath: '/usr/bin/node',
        buildsRepo: '',
        prodSitePort: '',
        prodApiPort: '',
        prodSiteApiPort: '',
        ...details,
        locales: details.locales ?? DEFAULT_LOCALES,
        components: details.components ?? componentsForPreset(preset),
        appLanding: wantsAppLanding(details, preset)
    };
}

// Files that should NEVER be auto-overwritten regardless of hash —
// these are runtime-state (env, lock, generated builds) where the
// template is just a starting sample, not a managed source.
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

// Files that the SCAFFOLD generates (not the template). They appear
// in the manifest but the template doesn't actually ship them, so
// the "in-manifest-but-not-in-template" removal path would otherwise
// delete them. List as predicates instead of paths because the
// project slug is part of the path.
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

// Template files that changed place: old project path → new one
// (`{{PROJECT_SLUG}}` as in the template). Only one-to-one moves; a
// file that is gone for good just leaves the template.
const MOVED = {
    // 1.11.0: one docs/ folder for the whole project.
    'doc/api.md': 'docs/api.md',
    'architecture.md': 'docs/architecture.md',
    'mobile/{{PROJECT_SLUG}}/docs/store-listing.md': 'docs/store.md',
    'mobile/{{PROJECT_SLUG}}/docs/store-copy.md': 'docs/store-copy.md',
    'mobile/{{PROJECT_SLUG}}/docs/screenshots.md': 'docs/screenshots.md',
    'mobile/{{PROJECT_SLUG}}/docs/releases.md': 'docs/releases/README.md',
    // 1.13.0: the scripts reference joins the other docs.
    'scripts/README.md': 'docs/scripts.md'
};

/**
 * Carries the project's copy of each moved file to its new path, and
 * its manifest hash with it, so the file walk sees an untouched file
 * (auto-update), an edited one (ask) or a deleted one (kept out)
 * exactly as if it had always lived there.
 *
 * @returns {Promise<string[]>} old paths that were moved
 */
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
            // Something of the user's is already there: leave both.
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

/** Removes the folders of `rels` that ended up empty, bottom up. */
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

/**
 * The two generated secrets are development values of the server
 * (`server/.env.sample`) and of the app that talks to it. A project
 * with no server renders them nowhere, so its manifest, which is
 * committed, does not carry them; `add server` mints them then.
 */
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
    // Tiny line-by-line diff — enough to make a decision. Full
    // patches go to a real merge tool.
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

/**
 * @param {string} projectDirArg
 * @param {object} [opts]
 * @param {boolean} [opts.yes]        accept template versions unasked
 * @param {boolean} [opts.keepEdited] never touch user-edited files;
 *                                    list them instead of asking
 * @param {object} [opts.details]     replaces the manifest's details
 *                                    (how `umpordez add` grows a
 *                                    project)
 * @param {string} [opts.preset]      manifest label for opts.details
 */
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

    // Secrets minted here (a server just added to a project that had
    // none) have to be the ones the manifest keeps, or the next update
    // would mint others and see every file that carries them changed.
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

    // ── Files the template ships ──────────────────────────────────
    for (const [rel, templateBuf] of template) {
        const projAbs = path.join(projectDir, rel);
        const templateHash = sha256(templateBuf);
        newHashes[rel] = templateHash;

        if (NEVER_OVERWRITE.has(rel)) {
            // Treated as a user-owned starting sample. Skip unless
            // missing — then add the sample.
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
                // The project had it and the user deleted it: a
                // choice, not a gap. It stays out.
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
            // Already up to date.
            skipped++;
            continue;
        }

        if (oldHash && projHash === oldHash) {
            // User hasn't touched it; safe to auto-update.
            await writeProjectFile(projectDir, rel, templateBuf);
            console.log(green('  ↑') + ` ${rel} ` + dim('(auto)'));
            updated++;
            continue;
        }

        if (oldHash === templateHash) {
            // User-edited, and the template has nothing new for it.
            skipped++;
            continue;
        }

        // User-edited (or never tracked). Ask.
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
        // Skip — keep user's version. The manifest records the
        // template version they declined, so we only ask again once
        // the template changes.
        kept.push(rel);
        console.log(dim('  =') + ` ${rel} ` + dim('(kept user)'));
        asked++;
        skipped++;
    }

    // ── Files in old manifest but no longer in template ───────────
    const removed = [];
    for (const rel of Object.keys(oldHashes)) {
        if (template.has(rel)) {
            continue;
        }
        const projAbs = path.join(projectDir, rel);
        if (!fs.existsSync(projAbs)) {
            continue;
        }

        // Generated assets (icons, splash, favicon) appear in the
        // manifest because the scaffold wrote them, but the template
        // doesn't actually ship them — they're produced by the icon
        // generator. Skip the removal branch for these so update
        // never deletes a working app's icons.
        if (isGeneratedAsset(rel)) {
            const projBuf = await fs.promises.readFile(projAbs);
            newHashes[rel] = sha256(projBuf);
            continue;
        }

        const projBuf = await fs.promises.readFile(projAbs);
        const projHash = sha256(projBuf);
        if (projHash === oldHashes[rel]) {
            // User didn't touch the now-removed file. Safe to delete.
            await fs.promises.rm(projAbs);
            console.log(red('  −') + ` ${rel} ` + dim('(removed)'));
            removed.push(rel);
        } else {
            // User edited it — leave alone and stop tracking it:
            // from here on the file is theirs.
            console.log(
                dim('  =') + ` ${rel} ` + dim('(kept; template dropped)')
            );
        }
    }

    await pruneEmptyDirs(projectDir, [...moved, ...removed]);

    // ── Ensure mobile icons exist (regenerate if missing) ─────────
    // After the file walk: if the project includes a mobile app and
    // any icon is missing from assets/, regenerate the full set from
    // the manifest's stored details. Idempotent: same primary color
    // + letter produces the same bytes, so this is a no-op when
    // everything is already in place.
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
            // Update hashes for the regenerated files so the new
            // manifest reflects them.
            for (const t of ICON_TARGETS) {
                const abs = path.join(mobileAssets, t.name);
                const rel = path.relative(projectDir, abs);
                newHashes[rel] = sha256(
                    await fs.promises.readFile(abs)
                );
            }
        }
    }

    // Same for the site's share image and home screen icon.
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

    // ── Persist new manifest ──────────────────────────────────────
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
    return { kept };
}

function getCurrentTemplateVersion() {
    const pkgPath = path.join(__dirname, 'package.json');
    try {
        return JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version;
    } catch {
        return 'unknown';
    }
}

/**
 * Called by create.mjs after a fresh scaffold. Records the hash of
 * every file the CLI itself wrote — never what else is in the
 * directory, or update would treat the user's files as its own.
 *
 * @param {string[]} files - project-relative paths
 */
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
