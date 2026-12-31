import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import inquirer from 'inquirer';
import { dim, green, red, yellow } from '../core/colors.mjs';
import { isMcpOnly } from '../core/components.mjs';
import { showNextSteps, showSummary } from '../core/create-summary.mjs';
import {
    PRESETS, VALIDATORS, presetName, resolveDetails
} from '../core/details.mjs';
import {
    DEFAULT_LOCALES, LANGUAGES, parseLocales
} from '../core/languages.mjs';
import { writeInitialManifest } from '../core/manifest.mjs';
import { writeProjectFile } from '../core/project-files.mjs';
import {
    GROUPS, MCP, MOBILE_EXTRAS, WORKER, confirm
} from '../core/questions.mjs';
import { refuse } from '../core/refuse.mjs';
import { renderTemplate } from '../core/render.mjs';
import { confirmVolume } from '../core/volume.mjs';
import { generateBrand } from '../brand/brand.mjs';

async function promptComponents() {
    const { mobile, server, adminUi = false, site, mcp, ...rest } =
        await inquirer.prompt([
            confirm('mobile', 'Mobile app? (Expo + SQLite)'),
            confirm('server', 'Server API? (Express + PostgreSQL: login, '
                + 'accounts, files)'),
            {
                ...confirm('adminUi', 'Admin webapp? (React + shadcn/ui)'),
                when: a => a.server
            },
            confirm('site', 'Public site? (landing page with SEO)'),
            confirm('mcp', 'MCP server? (tools for AI apps: Claude, '
                + 'ChatGPT, Cursor...)', false),
            {
                type: 'select',
                name: 'appLanding',
                message: 'Landing page:',
                choices: [
                    { name: 'SaaS (buttons go to the signup)', value: false },
                    { name: 'App store (download buttons + pricing)',
                        value: true }
                ],
                when: a => a.site && a.mobile && a.adminUi
            },
            {
                type: 'select',
                name: 'mobileStarter',
                message: 'Where does the app data live?',
                choices: [
                    { name: 'Only on the device (SQLite, no login)',
                        value: 'local' },
                    { name: 'Device + an API of mine (login, sync)',
                        value: 'full' }
                ],
                when: a => a.mobile && !a.server
            }
        ]);

    if (!mobile && !server && !site && !mcp) {
        console.log(red('  Pick at least one piece.'));
        return promptComponents();
    }

    const extras = mobile && rest.mobileStarter !== 'local'
        ? await inquirer.prompt(MOBILE_EXTRAS)
        : {};
    return {
        components: { server, adminUi, site, mobile, mcp },
        ...rest,
        ...extras
    };
}

async function promptKind() {
    const { kind } = await inquirer.prompt([{
        type: 'select',
        name: 'kind',
        message: 'What are you building?',
        choices: [
            ...Object.entries(PRESETS).map(([value, p]) => ({
                name: p.label, value
            })),
            { name: 'Custom: pick the pieces one by one',
                value: 'custom' },
        ],
    }]);
    return kind === 'custom'
        ? promptComponents()
        : PRESETS[kind].details;
}

async function customize(answers) {
    const current = resolveDetails(answers);
    const { groups } = await inquirer.prompt([{
        type: 'checkbox',
        name: 'groups',
        message: 'What do you want to change?',
        choices: Object.entries(GROUPS)
            .filter(([, g]) => g.when(current))
            .map(([value, g]) => ({ name: g.label, value })),
    }]);

    let next = answers;
    for (const key of groups) {
        const details = resolveDetails(next);
        const replies = await inquirer.prompt(
            GROUPS[key].questions(details)
        );
        const changed = Object.entries(replies).filter(
            ([k, v]) => v !== undefined && v !== details[k]
        );
        next = { ...next, ...Object.fromEntries(changed) };
    }
    return next;
}

async function promptLocales() {
    const choice = code => ({ name: LANGUAGES[code].name, value: code });
    const { locales } = await inquirer.prompt([{
        type: 'checkbox',
        name: 'locales',
        message: 'Languages:',
        choices: Object.keys(LANGUAGES).map(code => ({
            ...choice(code), checked: DEFAULT_LOCALES.includes(code)
        })),
        validate: picked => picked.length > 0 || 'Pick at least one',
    }]);
    if (locales.length === 1) {
        return locales;
    }
    const { first } = await inquirer.prompt([{
        type: 'select',
        name: 'first',
        message: 'Default language:',
        choices: locales.map(choice),
        default: DEFAULT_LOCALES.find(code => locales.includes(code)),
    }]);
    return parseLocales([first, ...locales]);
}

async function promptMissing(given) {
    const answers = given.components
        ? { ...given }
        : { ...await promptKind(), ...given };
    if (!answers.name) {
        const { name } = await inquirer.prompt([{
            type: 'input',
            name: 'name',
            message: 'Project name (e.g. "My Company"):',
            validate: VALIDATORS.name,
        }]);
        answers.name = name.trim();
    }
    if (!answers.locales && !isMcpOnly(answers.components)) {
        answers.locales = await promptLocales();
    }
    if (!answers.components.localWeb) {
        return answers;
    }
    const pieces = [WORKER, MCP]
        .filter(({ name }) => answers[name] === undefined);
    return { ...answers, ...await inquirer.prompt(pieces) };
}

async function confirmDetails(answers) {
    const details = resolveDetails(answers);
    showSummary(details);
    const { next } = await inquirer.prompt([{
        type: 'select',
        name: 'next',
        message: 'Look good?',
        choices: [
            { name: 'Create it', value: 'create' },
            { name: 'Customize something first', value: 'customize' },
            { name: 'Cancel', value: 'cancel' },
        ],
    }]);
    if (next === 'cancel') {
        return null;
    }
    return next === 'create'
        ? details
        : confirmDetails(await customize(answers));
}

export async function scaffoldProject(details) {
    const projectDir = path.resolve(details.outputDir);

    console.log('');
    const files = await renderTemplate(details);
    for (const [rel, content] of files) {
        await writeProjectFile(projectDir, rel, content);
    }
    console.log(
        green('[1/3]') + ` Template files... ${dim(`(${files.size})`)}`
    );

    const brand = await generateBrand({ projectDir, details });
    console.log(brand.length
        ? green('[2/3]') + ` Brand: icons, logo, images... ${
            dim(`(${brand.length}, ${details.brandStyle})`)}`
        : green('[2/3]') + dim(' No brand files for this kind'));

    await writeInitialManifest({
        projectDir,
        preset: presetName(details),
        details,
        files: [...files.keys(), ...brand],
        brand
    });
    execSync('git init', { cwd: projectDir, stdio: 'ignore' });
    console.log(green('[3/3]') + ' Manifest + git init...');
}

async function chooseDetails(given, yes) {
    if (!yes) {
        return confirmDetails(await promptMissing(given));
    }
    return resolveDetails(given.components
        ? given
        : { ...PRESETS.local.details, ...given });
}

async function confirmOverwrite(projectDir) {
    const { overwrite } = await inquirer.prompt([{
        type: 'confirm',
        name: 'overwrite',
        message: `${projectDir} is not empty. Files with the same `
            + 'name will be overwritten. Continue?',
        default: false,
    }]);
    return overwrite;
}

export async function createProject(given = {}, { yes = false } = {}) {
    const details = await chooseDetails(given, yes);
    if (!details) {
        console.log(yellow('Aborted. No files were created.'));
        return;
    }

    const projectDir = path.resolve(details.outputDir);
    const isEmpty = !fs.existsSync(projectDir)
        || !fs.readdirSync(projectDir).length;
    if (!isEmpty && yes) {
        refuse(`${projectDir} is not empty. Aborted.`);
        return;
    }
    if (!isEmpty && !await confirmOverwrite(projectDir)) {
        console.log(yellow('Aborted.'));
        return;
    }
    if (details.components.mobile && !await confirmVolume(projectDir, yes)) {
        console.log(yellow('Aborted. No files were created.'));
        return;
    }

    await scaffoldProject(details);

    console.log('');
    console.log(green.bold(`  ✓ "${details.name}" created successfully!`));
    console.log('');
    showNextSteps(details);
}
