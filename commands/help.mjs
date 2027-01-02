import figlet from 'figlet';
import { GLYPH_NAMES } from '../brand/marks.mjs';
import { STYLES } from '../brand/styles.mjs';
import { SETTABLE_DETAILS } from '../core/change-details.mjs';
import { cyan, dim, green } from '../core/terminal.mjs';
import { APP_OPTIONS, FLAGS, PRESETS } from '../core/details.mjs';
import { LANGUAGES } from '../core/languages.mjs';
import { kitVersion } from '../core/manifest.mjs';
import { PIECES } from './add.mjs';

export function showBanner() {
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
            `keys: ${Object.keys(SETTABLE_DETAILS).join(', ')}`,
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
        about: 'Install the deps of the last build again',
        more: () => [
            'umpordez build already installs them when a lockfile changed,',
            'and the deploy installs nothing. This is the install alone,',
            'committed and pushed: run it on your machine.',
            'e.g. umpordez build-deps ../builds'
        ]
    },
    brand: {
        args: '[path] [flags]',
        about: 'Change the icon and logo; with no flags, it asks',
        more: () => [
            `--style <${STYLES.join('|')}>`,
            '--mark <letters>  up to 3, in place of the initials; or one of',
            `  ${GLYPH_NAMES.join(', ')}`,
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

export function showCommandHelp(name) {
    console.log(green.bold('Usage:'));
    console.log(usage(name));
    console.log('');
    for (const line of COMMANDS[name].more()) {
        console.log(`  ${dim(line)}`);
    }
    console.log('');
}

export function showHelp() {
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

export function showVersion() {
    console.log(`${green('umpordez')} ${dim(`v${kitVersion()}`)}`);
}

export function showHelpFor(command) {
    if (Object.hasOwn(COMMANDS, command)) {
        showCommandHelp(command);
        return;
    }
    showHelp();
}
