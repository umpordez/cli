import os from 'node:os';
import path from 'node:path';
import inquirer from 'inquirer';
import { brandFiles, initialsOf } from '../brand/brand.mjs';
import {
    brandSource, logoProblem, readLogo, setLogo
} from '../brand/logo.mjs';
import { applyDetails } from '../core/apply-details.mjs';
import { SETTABLE, changeDetail } from '../core/change-details.mjs';
import { green, yellow } from '../core/colors.mjs';
import { openProject } from '../core/manifest.mjs';
import { LOOK } from '../core/questions.mjs';
import { refuse } from '../core/refuse.mjs';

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

function changeLook(current, opts) {
    let details = current;
    for (const key of ['brand', 'mark', 'color']) {
        if (opts[key] === undefined) {
            continue;
        }
        details = changeDetail(details, key, opts[key]);
        if (details.error) {
            return details;
        }
    }
    return details;
}

async function chooseLogo(projectDir, given) {
    if (given === DRAWN) {
        return null;
    }
    if (given !== undefined) {
        return findLogo(given);
    }
    const inUse = brandSource(projectDir);
    return inUse ? readLogo(inUse) : null;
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
    const details = changeLook(current, opts);
    if (details.error) {
        refuse(details.error);
        return;
    }
    const logo = await chooseLogo(projectDir, opts.logo);
    if (logo?.error) {
        refuse(logo.error);
        return;
    }
    if (opts.logo !== undefined) {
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
