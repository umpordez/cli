#!/usr/bin/env node

import chalk from 'chalk';
import figlet from 'figlet';
import { createRequire } from 'node:module';

import { createProject } from './create.mjs';
import { buildProject, buildDeps } from './build.mjs';
import { generateIcons } from './icons.mjs';
import { updateProject } from './update.mjs';
import { addToProject } from './add.mjs';
import { LANGUAGES } from './languages.mjs';
import { PRESETS, VALIDATORS } from './details.mjs';

const require = createRequire(import.meta.url);
const { version } = require('./package.json');

// umpordez.com design tokens
const green = chalk.hex('#02e027');
const cyan = chalk.hex('#00fff9');
const red = chalk.hex('#ff3c00');
const dim = chalk.hex('#a0a0a0');

// `umpordez create` flag → project detail.
const CREATE_FLAGS = {
    name: 'name',
    slug: 'slug',
    description: 'description',
    domain: 'domain',
    languages: 'locales',
    out: 'outputDir',
    color: 'primaryColor',
    theme: 'defaultTheme',
    'bundle-id': 'iosBundleId',
    'android-package': 'androidPackage',
    scheme: 'mobileScheme',
    'db-name': 'dbName',
    'db-user': 'dbUser',
    'db-password': 'dbPassword',
    'admin-email': 'adminEmail',
    'admin-password': 'adminPassword',
    'api-port': 'apiPort',
    'site-api-port': 'siteApiPort',
    'admin-port': 'adminUiPort',
    'site-port': 'sitePort',
};

function fail(message) {
    console.log(red(message));
    console.log(`Run ${green('umpordez --help')} to see the options.`);
    process.exit(1);
}

async function runCreate(args) {
    const { yes, preset, ...rest } = parseFlags(args);
    const given = {};

    if (preset !== undefined) {
        if (!Object.hasOwn(PRESETS, preset)) {
            fail(`Unknown preset: ${preset}`);
        }
        Object.assign(given, PRESETS[preset].details);
    }
    for (const [flag, value] of Object.entries(rest)) {
        const detail = CREATE_FLAGS[flag];
        if (!detail) {
            fail(`Unknown flag: --${flag}`);
        }
        const valid = value === true
            ? 'needs a value'
            : VALIDATORS[detail](value);
        if (valid !== true) {
            fail(`--${flag}: ${valid}`);
        }
        given[detail] = value;
    }
    if (yes && !given.name) {
        fail('--yes needs --name');
    }

    await createProject(given, { yes: !!yes });
}

function showBanner() {
    console.log('');
    console.log(green(figlet.textSync('umpordez', { font: 'Small' })));
    console.log(dim('  SaaS starter kit generator'));
    console.log(dim('  TypeScript + React + PostgreSQL + multi-tenant'));
    console.log(cyan('  youtube.com/ligeiro'));
    console.log('');
}

function showHelp() {
    showBanner();

    console.log(green.bold('Usage:'));
    console.log(`  umpordez              ${dim('Create a new project')}`);
    console.log(`  umpordez create ${dim('[flags]')}              ${dim('Same; flags skip questions')}`);
    console.log(`  umpordez add ${dim('<piece> [path] [--yes]')}  ${dim('Grow a project: server, admin, site, mobile, store, es...')}`);
    console.log(`  umpordez build ${dim('<app> <builds>')}       ${dim('Build for production')}`);
    console.log(`  umpordez build-deps ${dim('<builds>')}        ${dim('Install deps in build')}`);
    console.log(`  umpordez icons ${dim('[--from logo.png]')}    ${dim('Generate mobile icons')}`);
    console.log(`  umpordez update ${dim('<path> [--yes]')}      ${dim('Pull template updates into a project')}`);
    console.log(`  umpordez --help                  ${dim('Show this help')}`);
    console.log(`  umpordez --version               ${dim('Show version')}`);
    console.log('');
    console.log(green.bold('Create flags:'));
    console.log(`  --preset ${dim('<' + Object.keys(PRESETS).join('|') + '>')}`);
    console.log(`  --yes    ${dim('No questions: defaults for the rest (preset defaults to local)')}`);
    console.log(`  ${dim(Object.keys(CREATE_FLAGS).map(f => `--${f}`).join(' '))}`);
    console.log(`  ${dim(`--languages takes ${Object.keys(LANGUAGES).join(',')} — the first is the default`)}`);
    console.log(`  ${dim('e.g.')} umpordez create --preset local --name "Meu App" --yes`);
    console.log('');
    console.log(green.bold('What you get:'));
    console.log(`  ${green('>')} Pick components one-by-one: server API / admin webapp / site / mobile`);
    console.log(`  ${green('>')} Multi-tenant auth (cookie-based JWT)`);
    console.log(`  ${green('>')} Admin API + Site API (Express)`);
    console.log(`  ${green('>')} React admin panel (Vite + shadcn/ui)`);
    console.log(`  ${green('>')} PostgreSQL + Knex.js migrations`);
    console.log(`  ${green('>')} S3 file uploads with signed URLs`);
    console.log(`  ${green('>')} Public site — SaaS or app-store landing (EJS + i18n + SEO)`);
    console.log(`  ${green('>')} Mobile app (Expo + TS) — instant or animated splash`);
    console.log(`  ${green('>')} Store launch kit (listing, copy, changelog, screenshots)`);
    console.log(`  ${green('>')} Role-based access (admin/owner/manager/user)`);
    console.log(`  ${green('>')} Production build system with versioning`);
    console.log('');
}

function showVersion() {
    console.log(`${green('umpordez')} ${dim('v' + version)}`);
}

async function runBuild(args) {
    const appDir = args[1];
    const buildDir = args[2];

    if (!appDir || !buildDir) {
        console.log(red('Usage: umpordez build <app-dir> <build-dir>'));
        console.log('');
        console.log(dim('  <app-dir>    Path to the project (source)'));
        console.log(dim('  <build-dir>  Path to the builds output'));
        console.log('');
        console.log(dim('  Example:'));
        console.log(`  ${green('$')} umpordez build ../app ../builds`);
        process.exit(1);
    }

    await buildProject(appDir, buildDir);
}

// Flags that never take a value, so `--yes ./path` parses right.
const SWITCHES = new Set(['yes']);

function parseFlags(args) {
    const flags = {};
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (!a.startsWith('--')) {
            continue;
        }
        const key = a.slice(2);
        const next = args[i + 1];
        if (SWITCHES.has(key) || next === undefined
            || next.startsWith('--')) {
            flags[key] = true;
        } else {
            flags[key] = next;
            i++;
        }
    }
    return flags;
}

async function runIcons(args) {
    const flags = parseFlags(args.slice(1));
    const out = flags.out ?? './assets';
    const primary = flags.primary ?? '#2563eb';
    const letter = flags.letter ?? 'A';
    const sourcePath = typeof flags.from === 'string' ? flags.from : null;

    if (!flags.primary) {
        console.log(dim(`No --primary given, using default ${primary}`));
    }
    if (!flags.letter && !sourcePath) {
        console.log(dim(`No --letter given, using default ${letter}`));
    }

    console.log('');
    console.log(green('  Generating icons'));
    console.log(dim(`  Output: ${out}`));
    console.log(dim(`  Primary: ${primary}`));
    if (sourcePath) {
        console.log(dim(`  Source: ${sourcePath}`));
    } else {
        console.log(dim(`  Letter: ${letter}`));
    }
    console.log('');

    const written = await generateIcons({
        outDir: out,
        primaryColor: primary,
        letter: letter.charAt(0).toUpperCase(),
        sourcePath
    });
    for (const p of written) {
        console.log(`  ${green('✓')} ${p}`);
    }
    console.log('');
}

async function runBuildDeps(args) {
    const buildDir = args[1];

    if (!buildDir) {
        console.log(red('Usage: umpordez build-deps <build-dir>'));
        console.log('');
        console.log(dim('  <build-dir>  Path to the builds output'));
        console.log('');
        console.log(dim('  Example:'));
        console.log(`  ${green('$')} umpordez build-deps ../builds`);
        process.exit(1);
    }

    await buildDeps(buildDir);
}

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === 'create') {
    showBanner();
    await runCreate(args.slice(1));
} else if (command === 'add') {
    const [piece, dir] = args.slice(1).filter(a => !a.startsWith('--'));
    await addToProject(piece, dir ?? '.', {
        yes: args.includes('--yes')
    });
} else if (command === 'build') {
    await runBuild(args);
} else if (command === 'build-deps') {
    await runBuildDeps(args);
} else if (command === 'icons') {
    await runIcons(args);
} else if (command === 'update') {
    const flags = parseFlags(args.slice(1));
    const projectPath = args[1] && !args[1].startsWith('--')
        ? args[1]
        : '.';
    if (!projectPath) {
        console.log(red('Usage: umpordez update <path> [--yes]'));
        console.log(dim(
            '  --yes  Accept all auto-updates without prompting.'
        ));
        process.exit(1);
    }
    await updateProject(projectPath, { yes: !!flags.yes });
} else if (command === '--help' || command === '-h' || command === 'help') {
    showHelp();
} else if (command === '--version' || command === '-v') {
    showVersion();
} else {
    console.log(red(`Unknown command: ${command}`));
    console.log(`Run ${green('umpordez --help')} to see available commands.`);
    process.exit(1);
}
