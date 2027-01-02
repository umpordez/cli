import path from 'node:path';
import { FLAGS, VALIDATORS, resolveDetails } from './details.mjs';
import { brandFiles } from '../brand/brand.mjs';
import { brandSource } from '../brand/logo.mjs';
import { dim, green, yellow } from './terminal.mjs';
import { syncProject } from './sync/sync-project.mjs';

export const FIXED_KEYS = new Set(['slug', 'out', 'db-name']);

export const SETTABLE_DETAILS = Object.fromEntries(
    Object.entries(FLAGS).filter(([key]) => !FIXED_KEYS.has(key))
);

export const showValue = value => [value].flat().join(',');

function defaults(details) {
    const {
        name, slug, domain, components, mobileStarter, webPort
    } = details;
    return resolveDetails({
        name, slug, domain, components, mobileStarter, webPort
    });
}

export function changeDetail(details, key, value) {
    const detail = SETTABLE_DETAILS[key];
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
        if (k !== detail && showValue(details[k]) === showValue(before[k])) {
            next[k] = after[k];
        }
    }
    return next;
}

export function changesOf(current, details) {
    return Object.keys(details).filter(k => k !== 'outputDir'
        && showValue(details[k]) !== showValue(current[k] ?? ''));
}

function sayFiles(files) {
    const folders = Map.groupBy(files, rel => path.dirname(rel));
    for (const [folder, inside] of folders) {
        console.log(`    ${folder}/`);
        console.log(dim(
            `      ${inside.map(rel => path.basename(rel)).join(', ')}`
        ));
    }
}

function sayNextSteps(changed) {
    const touched = folder => changed.some(rel => rel.startsWith(folder));
    console.log(green('  Next:'));
    console.log('    Look at the images, then commit them.');
    if (touched('mobile/')) {
        console.log(
            `    App: ${green('./scripts/app/prebuild.sh')}, then build it `
            + 'again. A reload does not change its icon.'
        );
    }
    if (touched('ui/')) {
        console.log(
            '    Web: reload the page. A browser can keep the old tab icon '
            + 'for a while.'
        );
    }
}

function sayBrand({ changed, left }) {
    console.log(changed.length
        ? green('  New images:')
        : '  The images are the same as before.');
    sayFiles(changed);
    if (left.length) {
        console.log(yellow('  You replaced these yourself, so they stay:'));
        sayFiles(left);
        console.log(dim(
            `    ${green('umpordez brand --all')} draws them too.`
        ));
    }
    if (changed.length) {
        sayNextSteps(changed);
    }
    console.log('');
}

function sayKept(kept) {
    if (!kept.length) {
        return;
    }
    console.log(yellow(
        '  You edited these, so they kept the old value. '
        + 'Change them by hand:'
    ));
    for (const rel of kept) {
        console.log(`    ${rel}`);
    }
    console.log('');
}

export async function applyDetails(
    projectDir, current, details, { yes, redraw }
) {
    const changed = changesOf(current, details);
    if (changed.length) {
        console.log('');
    }
    for (const k of changed) {
        const [before, after] = [current[k] ?? '', details[k]].map(showValue);
        console.log(`  ${k}: ${dim(before)} → ${green(after)}`);
    }
    if (changed.includes('brandMark') && brandSource(projectDir)) {
        console.log(yellow(
            '  Your own logo is in use, so the mark does not show. '
            + `${green('umpordez brand --logo none')} goes back to it.`
        ));
    }
    const { kept, brand } = await syncProject(projectDir, {
        details, yes, keepEdited: yes, redraw
    });
    if (redraw && brandFiles(details).length) {
        sayBrand(brand);
    }
    sayKept(kept);
}
