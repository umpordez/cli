#!/usr/bin/env node

import figlet from 'figlet';
import path from 'node:path';
import { createRequire } from 'node:module';

import { createProject } from './commands/create.mjs';
import { buildProject } from './commands/build.mjs';
import { buildDeps, sendBuilds, startBuilds } from './commands/builds.mjs';
import {
    BRAND_GLYPHS, BRAND_STYLES, generateIcons, logoProblem, readLogo
} from './brand/brand.mjs';
import { savedBuilds } from './core/builds/saved-builds.mjs';
import { isGitUrl } from './core/git.mjs';
import { ADOPTED, findProject, readManifest } from './core/manifest.mjs';
import { updateProject } from './commands/update.mjs';
import { runAdopt } from './commands/adopt.mjs';
import { addToProject, PIECES } from './commands/add.mjs';
import {
    pushStores,
    RELEASE_SCRIPTS,
    releaseTargets,
    runGithubRelease,
    runRelease,
    runScript,
    SERVER,
    SERVER_TARGETS,
    showReleaseTargets,
    STORES
} from './commands/run.mjs';
import {
    changeBrand, redrawBrand, setInProject, SETTABLE
} from './commands/set.mjs';
import { LANGUAGES } from './core/languages.mjs';
import { APP_OPTIONS, FLAGS, PRESETS, VALIDATORS } from './core/details.mjs';
import { cyan, dim, green, red } from './core/colors.mjs';
import { asHexColor } from './core/text.mjs';

const require = createRequire(import.meta.url);
const { version } = require('./package.json');

function fail(message) {
    console.log(red(message));
    console.log(`Run ${green('umpordez --help')} to see the options.`);
    process.exit(1);
}

function optionsLeftOut(without, { components }) {
    if (!components?.mobile || !components.server) {
        fail('--without needs a preset with a login in the app');
    }
    const names = String(without).split(',');
    const unknown = names.find(name => !Object.hasOwn(APP_OPTIONS, name));
    if (unknown) {
        fail(`--without takes ${Object.keys(APP_OPTIONS).join(',')}`);
    }
    return Object.fromEntries(names.map(name => [APP_OPTIONS[name], false]));
}

async function runCreate(args) {
    const { yes, preset, worker, mcp, without, ...rest } = parseFlags(args);
    const given = {};

    if (preset !== undefined) {
        if (!Object.hasOwn(PRESETS, preset)) {
            fail(`Unknown preset: ${preset}`);
        }
        Object.assign(given, PRESETS[preset].details);
    }
    for (const [flag, value] of Object.entries(rest)) {
        const detail = FLAGS[flag];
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
    for (const [piece, wanted] of Object.entries({ worker, mcp })) {
        if (!wanted) {
            continue;
        }
        if (given.components?.localWeb) {
            given[piece] = true;
            continue;
        }
        if (piece !== 'mcp') {
            fail(`--${piece} needs --preset local-web`);
        }
        if (!given.components) {
            fail('--mcp needs --preset');
        }
        given.components = { ...given.components, mcp: true };
    }
    if (without !== undefined) {
        Object.assign(given, optionsLeftOut(without, given));
    }
    if (yes && !given.name) {
        fail('--yes needs --name');
    }

    await createProject(given, { yes: !!yes });
}

function showBanner() {
    console.log('');
    console.log(green(figlet.textSync('umpordez', { font: 'Small' })));
    console.log(dim('  Project generator: mobile, web, SaaS, local tools'));
    console.log(dim('  TypeScript + React + Expo + PostgreSQL'));
    console.log(cyan('  umpordez.com'));
    console.log('');
}

const COMMANDS = {
    create: {
        args: '[flags]',
        about: 'Create a new project (also plain `umpordez`)',
        more: () => [
            `--preset <${Object.keys(PRESETS).join('|')}>`,
            '--yes  no questions: defaults for the rest (preset: local)',
            '--worker  with --preset local-web: a second process for '
                + 'what runs on its own',
            '--mcp  an MCP server next to the preset; with local-web, '
                + 'one for your AI app to work on the data',
            `--without ${Object.keys(APP_OPTIONS).join(',')}  what the app `
                + 'with a login leaves out; `umpordez add` brings it later',
            Object.keys(FLAGS).map(f => `--${f}`).join(' '),
            `--languages takes ${Object.keys(LANGUAGES).join(',')}`
                + ': the first is the default',
            'e.g. umpordez create --preset local --name "My App" --yes'
        ]
    },
    add: {
        args: '<piece> [path] [--yes]',
        about: 'Grow a project: server, admin, site, mobile, worker, mcp...',
        more: () => [
            `pieces: ${Object.keys(PIECES).join(', ')}`,
            'Files you edited are kept and listed.'
        ]
    },
    set: {
        args: '<key> <value> [path] [--yes]',
        about: 'Change a detail: domain, name, color, ports, server-user...',
        more: () => [
            `keys: ${Object.keys(SETTABLE).join(', ')}`,
            'Derived values follow: a new domain moves the bundle ids,',
            'unless you changed them. Edited files are asked about;',
            '--yes keeps them. `umpordez set` lists the current values.',
            'e.g. umpordez set domain app.mycompany.com'
        ]
    },
    update: {
        args: '[path] [--yes]',
        about: 'Pull template updates into a project',
        more: () => [
            'Untouched files are updated, edited ones are asked about.',
            '--yes takes the template version of every edited file.'
        ]
    },
    adopt: {
        args: '[path] [--app name=folder] [--replace]',
        about: 'The release commands in a project umpordez did not make',
        more: () => [
            'Writes the release scripts in scripts/ and the manifest, and',
            'nothing else. For a project of an old version too, without',
            'the rest of the update. Safe to repeat: it updates them.',
            'It finds the Expo apps in mobile/ and mobile/<name>/. To name',
            'them, --app once for each; with a changelog of its own under',
            'a "# Heading" of CHANGELOG.md, add it:',
            '  --app free=mobile/shop --app "pro=mobile/shop-pro:Shop Pro"',
            '--replace  also over scripts of yours with the same name',
            'With more than one app, the release commands and run take',
            '--app <name> or --app all, or the app of the folder you are in.'
        ]
    },
    run: {
        args: '[script] [flags]',
        about: 'Run a script of the project, from any folder in it',
        more: () => [
            'With no script, lists the ones this project has.',
            'The flags go to the script: umpordez run ios --help.',
            'e.g. umpordez run ios  builds, installs and opens the app on',
            '     your iPhone, in Release, and gives the terminal back'
        ]
    },
    release: {
        args: '',
        about: 'What this project can release'
    },
    'release mobile': {
        args: '[flags]',
        about: 'Send the version for review in both stores, tag it, '
            + 'publish it on GitHub'
    },
    'release github': {
        args: '[version] [flags]',
        about: 'Tag a version and publish its release on GitHub'
    },
    'release server': {
        args: '',
        about: 'Build every piece that runs on the server',
        more: () => [
            'Builds into the builds folder of the project, as umpordez',
            'build does: a number, a commit, a tag and the push. Then it',
            'says what is left, which runs on the server:',
            '  cd /apps/<slug>/app && git pull && ./scripts/deploy/deploy.sh',
            'With one piece (api, site, admin, mcp), only that one is',
            'built, and the server restarts only that one:',
            '  ./scripts/deploy/deploy.sh --only api',
            'It takes no flag. `umpordez release` lists the pieces.'
        ]
    },
    'release api|site|admin|mcp': {
        args: '',
        about: 'Build one piece of the server'
    },
    'pre-release': {
        args: '[patch|minor|major]',
        about: 'Prepare a version for the stores: all but the binary'
    },
    archive: {
        args: '[flags]',
        about: 'Archive the iOS app and open it in Xcode, to look first'
    },
    push: {
        args: '[ios|android] [flags]',
        about: 'Send the build to the stores: both, iOS first',
        more: () => [
            'umpordez push ios      archives the iOS app and sends it to',
            '                       App Store Connect',
            'umpordez push android  builds the Android app and sends it',
            '                       to the internal track',
            'Each takes the flags of its script: umpordez push ios --help.',
            'With no store it runs the two, iOS first, with no flag. It',
            'stops at the first that fails, and the end says which one',
            'was sent, which failed and which did not start.'
        ]
    },
    'push builds': {
        args: '[builds]',
        about: 'Send the last build again, with no new one',
        more: () => [
            'umpordez build already pushes what it builds. This is the',
            'push alone: for a build that did not reach the remote, with',
            'no network or before the builds repository had one.',
            'With no path: the builds folder of the project you are in.'
        ]
    },
    'store-listing': {
        args: '[flags]',
        about: 'Send the store pages: texts, images, every language'
    },
    build: {
        args: '[app] [builds] [--only <piece>]',
        about: 'Build for production',
        more: () => [
            'Starts the builds repository when it is not one yet.',
            'With no paths: the project you are in and its builds folder.',
            '--only <piece>  api, site, admin or mcp: builds that one and',
            '  leaves the others in the builds folder as they are',
            'e.g. umpordez build',
            '     umpordez build --only site'
        ]
    },
    builds: {
        args: '[builds] [git url]',
        about: 'Start the builds repository',
        more: () => [
            'The folder, git, the remote and a first commit with a',
            'README, .gitignore (.env) and build-number. Builds that',
            'are already on the remote are taken first. Safe to repeat.',
            'Inside a project, the folder (../builds) and the url are',
            'saved in .umpordez/, so later neither is needed.',
            'e.g. umpordez builds git@github.com:me/app-builds.git'
        ]
    },
    'build-deps': {
        args: '<builds>',
        about: 'Install deps in a build',
        more: () => [
            'For a server with no clone of the project: a project\'s',
            'scripts/deploy/deploy.sh installs them itself, then restarts.',
            'e.g. umpordez build-deps ../builds'
        ]
    },
    brand: {
        args: '[path] [flags]',
        about: 'Change the icon and logo; with no flags, it asks',
        more: () => [
            `--style <${BRAND_STYLES.join('|')}>`,
            '--mark <letters>  up to 3, in place of the initials; or one of',
            `  ${BRAND_GLYPHS.join(', ')}`,
            '--color <hex>  the color of the project: the theme moves too',
            '--logo <file>  your own logo, a square SVG or PNG: it is saved',
            '  in brand/ and every image is made from it. --logo none goes',
            '  back to the drawn one. The logo that was there is kept, as',
            '  brand/logo-old-1.svg (or .png)',
            '--all  draw also the images you replaced by hand, which are',
            '  kept and listed without it',
            '--yes  no questions: the other files you edited stay as they are',
            'e.g. umpordez brand --style tile --mark spark',
            '     umpordez brand --logo ~/Desktop/logo.svg'
        ]
    },
    icons: {
        args: '--out <dir>',
        about: 'Only the mobile icon set, outside a project',
        more: () => [
            '--out <dir> (./assets)  --name <name>',
            '--style, --mark, --color and --logo as in umpordez brand',
            'The names they had still work: --primary, --letter and --from.'
        ]
    }
};

const SECTIONS = {
    Project: ['create', 'add', 'set', 'update', 'adopt', 'run'],
    Release: [
        'release', 'release mobile', 'release github', 'release server',
        'release api|site|admin|mcp'
    ],
    'Mobile, before the release': [
        'pre-release', 'archive', 'push', 'store-listing'
    ],
    Server: ['build', 'push builds', 'builds', 'build-deps'],
    Brand: ['brand', 'icons']
};

function row(command, args, about) {
    const gap = ' '.repeat(Math.max(2, 38 - command.length - args.length));
    return `  umpordez ${command} ${dim(args)}${gap}${dim(about)}`;
}

function usage(name) {
    return row(name, COMMANDS[name].args, COMMANDS[name].about);
}

function showCommandHelp(name) {
    console.log(green.bold('Usage:'));
    console.log(usage(name));
    console.log('');
    for (const line of COMMANDS[name].more()) {
        console.log(`  ${dim(line)}`);
    }
    console.log('');
}

function showHelp() {
    showBanner();

    for (const [title, names] of Object.entries(SECTIONS)) {
        console.log(green.bold(`${title}:`));
        for (const name of names) {
            console.log(usage(name));
        }
        console.log('');
    }
    console.log(row('<command>', '--help', 'More about one command'));
    console.log(row('--version', '', 'Show version'));
    console.log('');
    console.log(green.bold('Create flags:'));
    for (const line of COMMANDS.create.more()) {
        console.log(`  ${dim(line)}`);
    }
    console.log('');
    console.log(green.bold('Presets:'));
    for (const [name, preset] of Object.entries(PRESETS)) {
        console.log(`  ${green(name.padEnd(11))} ${dim(preset.label)}`);
    }
    console.log('');
    console.log(dim(
        '  Every project gets a README.md that documents it, a '
        + 'CHANGELOG.md,\n  a ROADMAP.md, AGENTS.md for coding agents, '
        + 'tests, and grows\n  with `umpordez add`.'
    ));
    console.log('');
}

function showVersion() {
    console.log(`${green('umpordez')} ${dim('v' + version)}`);
}

async function runBuild(args) {
    const { only, ...others } = parseFlags(args.slice(1));
    const [unknown] = Object.keys(others);
    if (unknown) {
        fail(`Unknown flag: --${unknown}`);
    }
    if (only === true) {
        fail('--only needs a piece: api, site, admin or mcp');
    }
    const paths = positional(args.slice(1));
    const appDir = paths[0] ?? findProject('.');
    const buildDir = paths[1] ?? savedBuilds(appDir).dir;

    if (!appDir || !buildDir) {
        console.log(red(
            'Usage: umpordez build [app-dir] [build-dir] [--only <piece>]'
        ));
        console.log('');
        console.log(dim('  <app-dir>    Path to the project (source)'));
        console.log(dim('  <build-dir>  Path to the builds output'));
        console.log('');
        console.log(dim('  Example:'));
        console.log(`  ${green('$')} umpordez build ../app ../builds`);
        process.exit(1);
    }

    await buildProject(appDir, buildDir, { only });
}

const GROWS_WITH = {
    mobile: 'umpordez add mobile',
    api: 'umpordez add server',
    site: 'umpordez add site',
    admin: 'umpordez add admin',
    mcp: 'umpordez add mcp',
    [SERVER]: 'umpordez add server (or site, admin, mcp)'
};

function refuseTarget(message) {
    console.log(red(message));
    console.log('');
    showReleaseTargets();
    return 1;
}

function refuseAbsent(projectDir, target) {
    const { preset, details } = readManifest(projectDir);
    console.log(red(target === SERVER
        ? 'This project has nothing that runs on a server.'
        : `This project has no ${target}.`));
    if (preset !== ADOPTED && !details?.components?.localWeb) {
        console.log(dim(`  To have it: ${GROWS_WITH[target]}`));
    }
    console.log(dim('  What it can release: umpordez release'));
    return 1;
}

const isHelp = args => args.includes('--help') || args.includes('-h');

function inThisProject(target, work) {
    const projectDir = findProject('.');
    if (!projectDir) {
        console.log(red('Not inside an umpordez project.'));
        return 1;
    }
    return releaseTargets().some(({ name }) => name === target)
        ? work(projectDir)
        : refuseAbsent(projectDir, target);
}

function releaseOnServer(target, args) {
    if (isHelp(args)) {
        showCommandHelp('release server');
        return 0;
    }
    return inThisProject(target, async projectDir => {
        if (args.length) {
            fail(`release ${target} takes no argument: ${args.join(' ')}`);
        }
        await buildProject(projectDir, savedBuilds(projectDir).dir, {
            only: target === SERVER ? undefined : target,
            isRelease: true
        });
        return 0;
    });
}

const RELEASES = {
    github: runGithubRelease,
    mobile: args => inThisProject(
        'mobile', () => runRelease('release mobile', args)
    ),
    ...Object.fromEntries(SERVER_TARGETS.map(target => [
        target, args => releaseOnServer(target, args)
    ]))
};

function release([target, ...args]) {
    if (target === undefined || isHelp([target])) {
        showReleaseTargets();
        return 0;
    }
    if (!Object.hasOwn(RELEASES, target)) {
        return refuseTarget(target.startsWith('-')
            ? `release needs a target before ${target}`
            : `Unknown release target: ${target}`);
    }
    return RELEASES[target](args);
}

function pushBuilds(args) {
    if (isHelp(args)) {
        showCommandHelp('push builds');
        return 0;
    }
    const [given, ...rest] = args;
    const buildDir = given ?? savedBuilds(findProject('.')).dir;
    if (rest.length || !buildDir) {
        fail('Usage: umpordez push builds [build-dir]');
    }
    return sendBuilds(buildDir);
}

const PUSHES = {
    ...Object.fromEntries(STORES.map(store => [
        store, args => runRelease(`push ${store}`, args)
    ])),
    builds: pushBuilds
};

const SWITCHES = new Set(['yes', 'worker', 'mcp', 'all']);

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

function check(flag, detail, value) {
    const valid = VALIDATORS[detail](value);
    if (valid !== true) {
        fail(`--${flag}: ${valid}`);
    }
    return value;
}

async function runIcons(args) {
    const flags = parseFlags(args.slice(1));
    const color = check(
        'color', 'primaryColor', flags.color ?? flags.primary ?? '#2563eb'
    );
    const sourcePath = flags.logo ?? flags.from;
    if (sourcePath !== undefined) {
        const logo = await readLogo(String(sourcePath));
        const problem = logo.error
            ?? (flags.logo ? logoProblem(logo) : null);
        if (problem) {
            fail(problem);
        }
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
    for (const p of written) {
        console.log(`  ${green('✓')} ${p}`);
    }
    console.log('');
}

const BRAND_FLAGS = ['style', 'mark', 'color', 'logo', 'all', 'yes'];

async function runBrand(args) {
    const flags = parseFlags(args.slice(1));
    const unknown = Object.keys(flags).find(f => !BRAND_FLAGS.includes(f));
    if (unknown) {
        fail(`Unknown flag: --${unknown}`);
    }
    const [dir = '.'] = positional(args.slice(1));
    refuseAdopted(dir);
    const asks = !Object.keys(flags).length
        && process.stdin.isTTY && process.stdout.isTTY;
    if (asks) {
        await changeBrand(dir);
        return;
    }
    const { style, ...rest } = flags;
    await redrawBrand(dir, { ...rest, brand: style });
}

function positional(args) {
    const out = [];
    for (let i = 0; i < args.length; i++) {
        if (!args[i].startsWith('--')) {
            out.push(args[i]);
        } else if (!SWITCHES.has(args[i].slice(2))) {
            i++;
        }
    }
    return out;
}

async function runBuilds(args) {
    const project = findProject('.');
    const saved = savedBuilds(project);
    const given = args.slice(1);
    const [buildDir, remote] = isGitUrl(given[0])
        ? [saved.dir, given[0]]
        : [given[0] ?? saved.dir, given[1]];
    if (!buildDir) {
        console.log(red('Usage: umpordez builds [build-dir] [git url]'));
        console.log('');
        console.log(dim('  Example:'));
        console.log(`  ${green('$')} umpordez builds ../builds `
            + 'git@github.com:me/app-builds.git');
        process.exit(1);
    }
    const known = path.resolve(buildDir) === saved.dir
        ? saved.repo
        : undefined;
    await startBuilds(buildDir, remote || known, project);
}

function runBuildDeps(args) {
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

    buildDeps(buildDir);
}

function withoutFlags(args) {
    return args.filter(a => !a.startsWith('--'));
}

function refuseAdopted(dir) {
    const projectDir = findProject(dir);
    if (projectDir && readManifest(projectDir).preset === ADOPTED) {
        fail('An adopted project has the release commands only.');
    }
}

async function runAdd(args) {
    const [piece, dir] = withoutFlags(args.slice(1));
    refuseAdopted(dir ?? '.');
    await addToProject(piece, dir ?? '.', { yes: args.includes('--yes') });
}

async function runSet(args) {
    const [key, value, dir] = withoutFlags(args.slice(1));
    refuseAdopted(dir ?? '.');
    await setInProject(key, value, dir ?? '.', {
        yes: args.includes('--yes')
    });
}

async function runUpdate(args) {
    const flags = parseFlags(args.slice(1));
    const projectPath = args[1] && !args[1].startsWith('--')
        ? args[1]
        : '.';
    if (readManifest(path.resolve(projectPath))?.preset === ADOPTED) {
        await runAdopt([projectPath]);
        return;
    }
    await updateProject(projectPath, { yes: !!flags.yes });
}

const HANDLERS = {
    create: async args => {
        showBanner();
        await runCreate(args.slice(1));
    },
    push: args => {
        process.exitCode = pushStores(args.slice(1));
    },
    run: () => {
        process.exitCode = runScript();
    },
    add: runAdd,
    adopt: args => runAdopt(args.slice(1)),
    set: runSet,
    update: runUpdate,
    build: runBuild,
    builds: runBuilds,
    'build-deps': runBuildDeps,
    icons: runIcons,
    brand: runBrand,
    help: () => showHelp(),
    '--version': () => showVersion(),
    '-v': () => showVersion()
};

function showHelpFor(command) {
    if (Object.hasOwn(COMMANDS, command)) {
        showCommandHelp(command);
        return;
    }
    showHelp();
}

function failUnknown(command) {
    console.log(red(`Unknown command: ${command}`));
    console.log(`Run ${green('umpordez --help')} to see available commands.`);
    process.exit(1);
}

async function main(args) {
    const command = args[0];

    if (command === 'run' && args[1] && !args[1].startsWith('-')) {
        process.exitCode = runScript(args[1], args.slice(2));
        return;
    }
    if (Object.hasOwn(RELEASE_SCRIPTS, command)) {
        process.exitCode = runRelease(command, args.slice(1));
        return;
    }
    if (command === 'release') {
        process.exitCode = await release(args.slice(1));
        return;
    }
    if (command === 'push' && Object.hasOwn(PUSHES, args[1])) {
        process.exitCode = await PUSHES[args[1]](args.slice(2));
        return;
    }
    if (args.includes('--help') || args.includes('-h')) {
        showHelpFor(command);
        return;
    }
    const name = command || 'create';
    if (!Object.hasOwn(HANDLERS, name)) {
        failUnknown(command);
    }
    await HANDLERS[name](args);
}

await main(process.argv.slice(2));
