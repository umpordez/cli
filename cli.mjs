#!/usr/bin/env node

import path from 'node:path';
import { generateIcons } from './brand/brand.mjs';
import { logoProblem, readLogo } from './brand/logo.mjs';
import { addToProject } from './commands/add.mjs';
import { runAdopt } from './commands/adopt.mjs';
import { changeBrand, redrawBrand } from './commands/brand.mjs';
import { buildProject } from './commands/build.mjs';
import { buildDeps, sendBuilds, startBuilds } from './commands/builds.mjs';
import { createProject } from './commands/create.mjs';
import {
    showBanner, showCommandHelp, showHelp, showHelpFor, showVersion
} from './commands/help.mjs';
import {
    RELEASE_SCRIPTS, STORES, pushStores, release, runRelease
} from './commands/release.mjs';
import { runScript } from './commands/run.mjs';
import { setInProject } from './commands/set.mjs';
import { runUpdate } from './commands/update.mjs';
import { isHelp, parseFlags, positional } from './core/args.mjs';
import { savedBuilds } from './core/builds/saved-builds.mjs';
import { dim, green, red } from './core/colors.mjs';
import { APP_OPTIONS, FLAGS, PRESETS, VALIDATORS } from './core/details.mjs';
import { isGitUrl } from './core/git.mjs';
import { ADOPTED, findProject, readManifest } from './core/manifest.mjs';
import { stopWithHelp } from './core/refuse.mjs';
import { asHexColor } from './core/text.mjs';

function check(flag, detail, value) {
    const valid = value === true ? 'needs a value' : VALIDATORS[detail](value);
    if (valid !== true) {
        stopWithHelp(`--${flag}: ${valid}`);
    }
    return value;
}

function refuseUnknown(flags, known) {
    const unknown = Object.keys(flags).find(flag => !known.includes(flag));
    if (unknown) {
        stopWithHelp(`Unknown flag: --${unknown}`);
    }
}

function stopWithUsage(usage, argumentLines, example) {
    console.log(red(`Usage: umpordez ${usage}`));
    console.log('');
    for (const line of argumentLines) {
        console.log(dim(`  ${line}`));
    }
    if (argumentLines.length) {
        console.log('');
    }
    console.log(dim('  Example:'));
    console.log(`  ${green('$')} umpordez ${example}`);
    process.exit(1);
}

function refuseAdopted(dir) {
    const projectDir = findProject(dir);
    if (projectDir && readManifest(projectDir).preset === ADOPTED) {
        stopWithHelp('An adopted project has the release commands only.');
    }
}

function presetDetails(preset) {
    if (preset === undefined) {
        return {};
    }
    if (!Object.hasOwn(PRESETS, preset)) {
        stopWithHelp(`Unknown preset: ${preset}`);
    }
    return PRESETS[preset].details;
}

function detailsOfFlags(flags) {
    refuseUnknown(flags, Object.keys(FLAGS));
    return Object.fromEntries(Object.entries(flags).map(
        ([flag, value]) => [FLAGS[flag], check(flag, FLAGS[flag], value)]
    ));
}

function extraPieces({ worker, mcp }, { components }) {
    if (components?.localWeb) {
        return { ...(worker && { worker }), ...(mcp && { mcp }) };
    }
    if (worker) {
        stopWithHelp('--worker needs --preset local-web');
    }
    if (mcp && !components) {
        stopWithHelp('--mcp needs --preset');
    }
    return mcp ? { components: { ...components, mcp: true } } : {};
}

function optionsLeftOut(without, { components }) {
    if (without === undefined) {
        return {};
    }
    if (!components?.mobile || !components.server) {
        stopWithHelp('--without needs a preset with a login in the app');
    }
    const names = String(without).split(',');
    if (!names.every(name => Object.hasOwn(APP_OPTIONS, name))) {
        stopWithHelp(`--without takes ${Object.keys(APP_OPTIONS).join(',')}`);
    }
    return Object.fromEntries(names.map(name => [APP_OPTIONS[name], false]));
}

async function runCreate(args) {
    showBanner();
    const { yes, preset, worker, mcp, without, ...flags } = parseFlags(args);
    const given = { ...presetDetails(preset), ...detailsOfFlags(flags) };
    Object.assign(given, extraPieces({ worker, mcp }, given));
    Object.assign(given, optionsLeftOut(without, given));
    if (yes && !given.name) {
        stopWithHelp('--yes needs --name');
    }
    await createProject(given, { yes: !!yes });
}

async function runBuild(args) {
    const flags = parseFlags(args);
    refuseUnknown(flags, ['only']);
    if (flags.only === true) {
        stopWithHelp('--only needs a piece: api, site, admin or mcp');
    }
    const [appDir = findProject('.'), givenBuilds] = positional(args);
    const buildsDir = givenBuilds ?? savedBuilds(appDir).dir;
    if (!appDir || !buildsDir) {
        stopWithUsage(
            'build [app-dir] [build-dir] [--only <piece>]',
            [
                '<app-dir>    Path to the project (source)',
                '<build-dir>  Path to the builds output'
            ],
            'build ../app ../builds'
        );
    }
    await buildProject(appDir, buildsDir, { only: flags.only });
}

async function runBuilds(args) {
    const project = findProject('.');
    const saved = savedBuilds(project);
    const [buildsDir = saved.dir, remote] = isGitUrl(args[0])
        ? [saved.dir, args[0]]
        : args;
    if (!buildsDir) {
        stopWithUsage(
            'builds [build-dir] [git url]', [],
            'builds ../builds git@github.com:me/app-builds.git'
        );
    }
    const isSaved = path.resolve(buildsDir) === saved.dir;
    await startBuilds(
        buildsDir, remote || (isSaved ? saved.repo : ''), project
    );
}

function runBuildDeps([buildsDir]) {
    if (!buildsDir) {
        stopWithUsage(
            'build-deps <build-dir>',
            ['<build-dir>  Path to the builds output'],
            'build-deps ../builds'
        );
    }
    buildDeps(buildsDir);
}

function pushBuilds(args) {
    if (isHelp(args)) {
        showCommandHelp('push builds');
        return 0;
    }
    const [buildsDir = savedBuilds(findProject('.')).dir, ...rest] = args;
    if (rest.length || !buildsDir) {
        stopWithHelp('Usage: umpordez push builds [build-dir]');
    }
    return sendBuilds(buildsDir);
}

const PUSHES = {
    ...Object.fromEntries(STORES.map(store => [
        store, args => runRelease(`push ${store}`, args)
    ])),
    builds: pushBuilds
};

async function checkLogo(file, isLogo) {
    const logo = await readLogo(String(file));
    const problem = logo.error ?? (isLogo ? logoProblem(logo) : null);
    if (problem) {
        stopWithHelp(problem);
    }
}

async function runIcons(args) {
    const flags = parseFlags(args);
    const color = check(
        'color', 'primaryColor', flags.color ?? flags.primary ?? '#2563eb'
    );
    const sourcePath = flags.logo ?? flags.from;
    if (sourcePath !== undefined) {
        await checkLogo(sourcePath, !!flags.logo);
    }
    const written = await generateIcons({
        outDir: flags.out ?? './assets',
        primaryColor: asHexColor(color),
        name: flags.name ?? 'A',
        mark: check('mark', 'brandMark', flags.mark ?? flags.letter ?? ''),
        style: check('style', 'brandStyle', flags.style ?? 'monogram'),
        sourcePath
    });
    console.log('');
    for (const file of written) {
        console.log(`  ${green('✓')} ${file}`);
    }
    console.log('');
}

async function runBrand(args) {
    const flags = parseFlags(args);
    refuseUnknown(flags, ['style', 'mark', 'color', 'logo', 'all', 'yes']);
    const [dir = '.'] = positional(args);
    refuseAdopted(dir);
    const canAsk = !Object.keys(flags).length
        && process.stdin.isTTY && process.stdout.isTTY;
    if (canAsk) {
        await changeBrand(dir);
        return;
    }
    const { style, ...rest } = flags;
    await redrawBrand(dir, { ...rest, brand: style });
}

async function runAdd(args) {
    const [piece, dir = '.'] = positional(args);
    refuseAdopted(dir);
    await addToProject(piece, dir, { yes: args.includes('--yes') });
}

async function runSet(args) {
    const [key, value, dir = '.'] = positional(args);
    refuseAdopted(dir);
    await setInProject(key, value, dir, { yes: args.includes('--yes') });
}

const HANDLERS = {
    create: runCreate,
    push: args => {
        process.exitCode = pushStores(args);
    },
    run: () => {
        process.exitCode = runScript();
    },
    add: runAdd,
    adopt: runAdopt,
    set: runSet,
    update: args => {
        const [dir = '.'] = positional(args);
        return runUpdate(dir, { yes: args.includes('--yes') });
    },
    build: runBuild,
    builds: runBuilds,
    'build-deps': runBuildDeps,
    icons: runIcons,
    brand: runBrand,
    help: showHelp,
    '--version': showVersion,
    '-v': showVersion
};

function failUnknown(command) {
    console.log(red(`Unknown command: ${command}`));
    console.log(`Run ${green('umpordez --help')} to see available commands.`);
    process.exit(1);
}

function runnerOf(command, args) {
    const [first, ...rest] = args;
    if (command === 'run' && first && !first.startsWith('-')) {
        return () => runScript(first, rest);
    }
    if (Object.hasOwn(RELEASE_SCRIPTS, command)) {
        return () => runRelease(command, args);
    }
    if (command === 'release') {
        return () => release(args);
    }
    return command === 'push' && Object.hasOwn(PUSHES, first)
        ? () => PUSHES[first](rest)
        : null;
}

async function main([command = 'create', ...args]) {
    const runWithOwnHelp = runnerOf(command, args);
    if (runWithOwnHelp) {
        process.exitCode = await runWithOwnHelp();
        return;
    }
    if (isHelp([command, ...args])) {
        showHelpFor(command);
        return;
    }
    if (!Object.hasOwn(HANDLERS, command)) {
        failUnknown(command);
    }
    await HANDLERS[command](args);
}

await main(process.argv.slice(2));
