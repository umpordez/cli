import {
    FIXED_KEYS, SETTABLE_DETAILS, applyDetails, changeDetail, changesOf,
    showValue
} from '../core/change-details.mjs';
import { dim, green, refuse } from '../core/terminal.mjs';
import {
    detailsFromManifest, openProject, readManifest
} from '../core/manifest.mjs';

const REDRAWS = new Set([
    'primaryColor', 'name', 'description', 'brandStyle', 'brandMark'
]);

function showSettable(current) {
    console.log(green('Usage: umpordez set <key> <value> [path] [--yes]'));
    console.log('');
    for (const [key, detail] of Object.entries(SETTABLE_DETAILS)) {
        const value = current ? showValue(current[detail] ?? '') : '';
        console.log(`  ${green(key.padEnd(16))} ${dim(value)}`);
    }
    console.log('');
    console.log(dim(
        `  Fixed after create: ${[...FIXED_KEYS].join(', ')}. `
        + '--yes keeps the files you edited.'
    ));
}

export async function setInProject(key, value, projectDir, opts = {}) {
    if (key === undefined || value === undefined) {
        const manifest = readManifest(projectDir);
        showSettable(manifest?.details && detailsFromManifest(manifest));
        process.exitCode = key === undefined ? 0 : 1;
        return;
    }
    const current = openProject(projectDir);
    if (!current) {
        return;
    }
    const details = changeDetail(current, key, value);
    if (details.error) {
        refuse(details.error);
        console.log(`Run ${green('umpordez set')} to see the keys.`);
        return;
    }
    const changed = changesOf(current, details);
    if (!changed.length) {
        console.log(`Nothing to do: ${key} already is ${value}.`);
        return;
    }
    await applyDetails(projectDir, current, details, {
        yes: opts.yes,
        redraw: changed.some(k => REDRAWS.has(k)) ? 'ours' : undefined
    });
}
