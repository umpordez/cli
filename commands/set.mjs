import { applyDetails } from '../core/apply-details.mjs';
import {
    FIXED, SETTABLE, changeDetail, changesOf, showValue
} from '../core/change-details.mjs';
import { dim, green } from '../core/colors.mjs';
import {
    detailsFromManifest, openProject, readManifest
} from '../core/manifest.mjs';
import { refuse } from '../core/refuse.mjs';

const REDRAWS = new Set([
    'primaryColor', 'name', 'description', 'brandStyle', 'brandMark'
]);

function showSettable(current) {
    console.log(green('Usage: umpordez set <key> <value> [path] [--yes]'));
    console.log('');
    for (const [key, detail] of Object.entries(SETTABLE)) {
        const value = current ? showValue(current[detail] ?? '') : '';
        console.log(`  ${green(key.padEnd(16))} ${dim(value)}`);
    }
    console.log('');
    console.log(dim(
        `  Fixed after create: ${[...FIXED].join(', ')}. `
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
