import path from 'node:path';
import os from 'node:os';
import inquirer from 'inquirer';
import { FLAGS, VALIDATORS, resolveDetails } from '../core/details.mjs';
import { LOOK } from './create.mjs';
import {
    brandFiles,
    brandSource,
    initialsOf,
    logoProblem,
    readLogo,
    setLogo
} from '../brand/brand.mjs';
import { detailsFromManifest, readManifest } from '../core/manifest.mjs';
import { updateProject } from './update.mjs';
import { dim, green, red, yellow } from '../core/colors.mjs';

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

function openProject(projectDir) {
    const manifest = readManifest(projectDir);
    if (!manifest?.details) {
        console.log(red(
            `${projectDir} is not an umpordez project `
            + '(no .umpordez/manifest.json).'
        ));
        process.exitCode = 1;
        return null;
    }
    return detailsFromManifest(manifest);
}

function refuse(message) {
    console.log(red(message));
    process.exitCode = 1;
}

function changesOf(current, details) {
    return Object.keys(details).filter(k => k !== 'outputDir'
        && show(details[k]) !== show(current[k] ?? ''));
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
    if (changed.length) {
        console.log(green('  New images:'));
        sayFiles(changed);
    } else {
        console.log('  The images are the same as before.');
    }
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

async function applyDetails(projectDir, current, details, { yes, redraw }) {
    const changed = changesOf(current, details);
    if (changed.length) {
        console.log('');
    }
    for (const k of changed) {
        console.log(`  ${k}: ${dim(show(current[k] ?? ''))} → ${
            green(show(details[k]))}`);
    }
    if (changed.includes('brandMark') && brandSource(projectDir)) {
        console.log(yellow(
            '  Your own logo is in use, so the mark does not show. '
            + `${green('umpordez brand --logo none')} goes back to it.`
        ));
    }
    const { kept, brand } = await updateProject(projectDir, {
        details, yes, keepEdited: yes, redraw
    });
    if (redraw && brandFiles(details).length) {
        sayBrand(brand);
    }
    sayKept(kept);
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
    const details = change(current, key, value);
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

const DRAWN = 'none';

async function findLogo(file) {
    if (typeof file !== 'string' || !file) {
        return { error: 'Which file? Give the path of an SVG or PNG.' };
    }
    const logo = await readLogo(path.resolve(file));
    const error = logo.error ?? logoProblem(logo);
    return error ? { error } : logo;
}

function sayLogo({ saved, aside }, logo) {
    console.log('');
    if (saved) {
        console.log(`  Your logo is in ${green(saved)}.`);
    }
    for (const rel of aside) {
        console.log(`  The logo that was there is now in ${green(rel)}.`);
    }
    if (logo?.solid) {
        console.log(yellow(
            '  It has no transparent background, so the notification and '
            + 'the themed\n  Android icons come out as a plain square.'
        ));
    }
}

export async function redrawBrand(projectDir, opts = {}) {
    const current = openProject(projectDir);
    if (!current) {
        return;
    }
    if (!brandFiles(current).length) {
        console.log('This kind of project has no brand files.');
        return;
    }
    let details = current;
    for (const key of ['brand', 'mark', 'color']) {
        if (opts[key] === undefined) {
            continue;
        }
        details = change(details, key, opts[key]);
        if (details.error) {
            refuse(details.error);
            return;
        }
    }

    const changesLogo = opts.logo !== undefined;
    const inUse = brandSource(projectDir);
    let logo = null;
    if (changesLogo && opts.logo !== DRAWN) {
        logo = await findLogo(opts.logo);
    } else if (!changesLogo && inUse) {
        logo = await readLogo(inUse);
    }
    if (logo?.error) {
        refuse(logo.error);
        return;
    }
    if (changesLogo) {
        sayLogo(setLogo(projectDir, logo), logo);
    }
    await applyDetails(projectDir, current, details, {
        yes: opts.yes, redraw: opts.all ? 'all' : 'ours'
    });
}

function typedPath(text) {
    return text.trim()
        .replace(/^(['"])(.*)\1$/, '$2')
        .replace(/\\([^\w])/g, '$1')
        .replace(/^~(?=\/)/, os.homedir());
}

const LOGO_QUESTION = {
    type: 'input',
    name: 'logo',
    message: 'Your logo, an SVG or PNG (type the path or drop the file here):',
    filter: typedPath,
    validate: async file => (await findLogo(typedPath(file))).error ?? true
};

export async function askBrand(details, ownLogo, prompt = inquirer.prompt) {
    const { what } = await prompt([{
        type: 'select',
        name: 'what',
        message: 'What do you want to change?',
        choices: [
            { name: `Style (now ${details.brandStyle})`, value: 'brand' },
            ...(ownLogo ? [] : [{
                name: `Mark: letters or a drawing (now ${
                    details.brandMark || initialsOf(details.name)})`,
                value: 'mark'
            }]),
            { name: `Color (now ${details.primaryColor})`, value: 'color' },
            {
                name: ownLogo
                    ? 'My logo: use another file'
                    : 'Use my own logo file',
                value: 'logo'
            },
            ...(ownLogo ? [{
                name: 'Stop using my logo, go back to the drawn one',
                value: 'drawn'
            }] : []),
            { name: 'Nothing, only draw the images again', value: 'again' },
            { name: 'Cancel', value: 'cancel' }
        ]
    }]);
    if (what === 'cancel') {
        return null;
    }
    if (what === 'again') {
        return {};
    }
    if (what === 'drawn') {
        return { logo: DRAWN };
    }
    if (what === 'logo') {
        return prompt([LOGO_QUESTION]);
    }
    const replies = await prompt(LOOK[what](details));
    return { [what]: replies[SETTABLE[what]] };
}

export async function changeBrand(projectDir, prompt) {
    const details = openProject(projectDir);
    if (!details) {
        return;
    }
    const answers = brandFiles(details).length
        ? await askBrand(details, brandSource(projectDir), prompt)
        : {};
    if (!answers) {
        console.log('Nothing was changed.');
        return;
    }
    await redrawBrand(projectDir, { ...answers, yes: true });
}
