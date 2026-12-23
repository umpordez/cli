import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { FLAGS, VALIDATORS, resolveDetails } from './details.mjs';
import { BRAND_SOURCES, brandFiles } from './brand.mjs';
import {
    detailsFromManifest,
    readManifest,
    updateProject
} from './update.mjs';
import { dim, green, red, yellow } from './colors.mjs';

const FIXED = new Set(['slug', 'out', 'db-name']);

export const SETTABLE = Object.fromEntries(
    Object.entries(FLAGS).filter(([key]) => !FIXED.has(key))
);

const show = value => [value].flat().join(',');

function defaults(details) {
    const {
        name, slug, domain, components, mobileStarter, webPort
    } = details;
    return resolveDetails({
        name, slug, domain, components, mobileStarter, webPort
    });
}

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

function dropDrawnBrand(projectDir, manifest, details, { all = false } = {}) {
    const recorded = manifest.brand ?? {};
    const kept = [];
    for (const rel of brandFiles(details)) {
        const abs = path.join(projectDir, rel);
        if (!fs.existsSync(abs)) {
            continue;
        }
        const hash = crypto.createHash('sha256')
            .update(fs.readFileSync(abs)).digest('hex');
        if (all || hash === recorded[rel]) {
            fs.rmSync(abs);
        } else {
            kept.push(rel);
        }
    }
    return kept;
}

function sayKeptBrand(kept) {
    if (!kept.length) {
        return;
    }
    console.log(yellow(
        '  These brand files are yours (not drawn by umpordez, or '
        + 'edited), so they stay:'
    ));
    for (const rel of kept) {
        console.log(`    ${rel}`);
    }
    console.log(dim(
        `  ${green('umpordez brand --all')} draws them again; `
        + `${BRAND_SOURCES[0]} makes every file from your own logo.`
    ));
    console.log('');
}

const REDRAWS = new Set([
    'primaryColor', 'name', 'description', 'brandStyle', 'brandMark'
]);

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

    const keptBrand = changed.some(k => REDRAWS.has(k))
        ? dropDrawnBrand(projectDir, manifest, details)
        : [];
    const { kept } = await updateProject(projectDir, {
        details,
        yes: opts.yes,
        keepEdited: opts.yes
    });
    sayKeptBrand(keptBrand);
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

export async function redrawBrand(projectDir, opts = {}) {
    const manifest = readManifest(projectDir);
    if (!manifest?.details) {
        console.log(red(
            `${projectDir} is not an umpordez project `
            + '(no .umpordez/manifest.json).'
        ));
        process.exitCode = 1;
        return;
    }
    let details = detailsFromManifest(manifest);
    for (const key of ['brand', 'mark']) {
        if (opts[key] === undefined) {
            continue;
        }
        details = change(details, key, opts[key]);
        if (details.error) {
            console.log(red(details.error));
            process.exitCode = 1;
            return;
        }
    }
    if (!brandFiles(details).length) {
        console.log('This kind of project has no brand files.');
        return;
    }
    const kept = dropDrawnBrand(projectDir, manifest, details, {
        all: opts.all
    });
    await updateProject(projectDir, {
        details, yes: opts.yes, keepEdited: opts.yes
    });
    sayKeptBrand(kept);
}
