/**
 * `umpordez set <key> <value> [path]` — change a detail after create.
 *
 * Same path as `add`: new details, render again, and the update
 * engine merges (untouched files follow, edited ones are asked about
 * or kept). Details derived from the changed one follow too, unless
 * the user changed them: a new domain moves the bundle ids only if
 * they still are what the old domain gave.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { FLAGS, VALIDATORS, resolveDetails } from './details.mjs';
import {
    ICON_TARGETS,
    SITE_IMAGES,
    SITE_IMAGE_DIR
} from './icons.mjs';
import {
    detailsFromManifest,
    readManifest,
    updateProject
} from './update.mjs';
import { dim, green, red, yellow } from './colors.mjs';

// Changing these moves or breaks what is outside the template (the
// app's folder, native projects, the database), so they stay.
const FIXED = new Set(['slug', 'out', 'db-name']);

/** `umpordez set` key → detail. */
export const SETTABLE = Object.fromEntries(
    Object.entries(FLAGS).filter(([key]) => !FIXED.has(key))
);

const show = value => [value].flat().join(',');

// What resolveDetails() would fill in for these details.
function defaults(details) {
    const {
        name, slug, domain, components, mobileStarter, webPort
    } = details;
    return resolveDetails({
        name, slug, domain, components, mobileStarter, webPort
    });
}

/**
 * Details after `key = value`, with the derived ones that followed.
 *
 * @returns {object} details, or { error }
 */
export function change(details, key, value) {
    const detail = SETTABLE[key];
    if (!detail) {
        return { error: `Unknown key: ${key}` };
    }
    const valid = VALIDATORS[detail](value);
    if (valid !== true) {
        return { error: `${key}: ${valid}` };
    }
    const next = resolveDetails({ ...details, [detail]: value });
    const before = defaults(details);
    const after = defaults(next);
    for (const k of Object.keys(after)) {
        if (k !== detail && show(details[k]) === show(before[k])) {
            next[k] = after[k];
        }
    }
    return next;
}

// Images the CLI drew from the name and color, untouched since: update
// draws them again when they're missing.
function dropGeneratedIcons(projectDir, manifest, slug) {
    const drawn = [
        ...ICON_TARGETS.map(t => `mobile/${slug}/assets/${t.name}`),
        ...SITE_IMAGES.map(name => `${SITE_IMAGE_DIR}/${name}`)
    ];
    for (const rel of drawn) {
        const abs = path.join(projectDir, rel);
        if (!fs.existsSync(abs)) {
            continue;
        }
        const hash = crypto.createHash('sha256')
            .update(fs.readFileSync(abs)).digest('hex');
        if (hash === manifest.files[rel]) {
            fs.rmSync(abs);
        }
    }
}

export function showSettable(current) {
    console.log(green('Usage: umpordez set <key> <value> [path] [--yes]'));
    console.log('');
    for (const [key, detail] of Object.entries(SETTABLE)) {
        const value = current ? show(current[detail] ?? '') : '';
        console.log(`  ${green(key.padEnd(16))} ${dim(value)}`);
    }
    console.log('');
    console.log(dim(
        `  Fixed after create: ${[...FIXED].join(', ')}. `
        + '--yes keeps the files you edited.'
    ));
}

export async function setInProject(key, value, projectDir, opts = {}) {
    const manifest = readManifest(projectDir);
    const current = manifest?.details && detailsFromManifest(manifest);
    if (key === undefined || value === undefined) {
        showSettable(current);
        process.exitCode = key === undefined ? 0 : 1;
        return;
    }
    if (!current) {
        console.log(red(
            `${projectDir} is not an umpordez project `
            + '(no .umpordez/manifest.json).'
        ));
        process.exitCode = 1;
        return;
    }

    const details = change(current, key, value);
    if (details.error) {
        console.log(red(details.error));
        console.log(`Run ${green('umpordez set')} to see the keys.`);
        process.exitCode = 1;
        return;
    }
    const changed = Object.keys(details)
        .filter(k => show(details[k]) !== show(current[k] ?? ''));
    if (!changed.length) {
        console.log(`Nothing to do — ${key} already is ${value}.`);
        return;
    }
    console.log('');
    for (const k of changed) {
        console.log(`  ${k}: ${dim(show(current[k] ?? ''))} → ${
            green(show(details[k]))}`);
    }

    if (changed.includes('primaryColor') || changed.includes('name')) {
        dropGeneratedIcons(projectDir, manifest, details.slug);
    }
    const { kept } = await updateProject(projectDir, {
        details,
        yes: opts.yes,
        keepEdited: opts.yes
    });
    if (kept.length) {
        console.log(yellow(
            '  You edited these, so they kept the old value. '
            + 'Change them by hand:'
        ));
        for (const rel of kept) {
            console.log(`    ${rel}`);
        }
        console.log('');
    }
}
