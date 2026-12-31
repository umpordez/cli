import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isHelp } from '../core/args.mjs';
import { serverPieces } from '../core/builds/project-pieces.mjs';
import { savedBuilds } from '../core/builds/saved-builds.mjs';
import { dim, green, red } from '../core/colors.mjs';
import { mobileApps } from '../core/components.mjs';
import {
    ADOPTED, detailsFromManifest, findProject, readManifest
} from '../core/manifest.mjs';
import { eachApp } from '../core/project-apps.mjs';
import {
    runProgram, scriptsOf, startScript
} from '../core/project-scripts.mjs';
import { stopWithHelp } from '../core/refuse.mjs';
import { buildProject } from './build.mjs';
import { showCommandHelp } from './help.mjs';

export const RELEASE_SCRIPTS = {
    'pre-release': ['pre-release'],
    archive: ['archive-ios'],
    'push ios': ['archive-ios', '--upload'],
    'push android': ['release-android'],
    'store-listing': ['store-listing'],
    'release mobile': ['submit-review']
};

const GITHUB_RELEASE = 'github-release';
const BUNDLED_GITHUB_RELEASE = fileURLToPath(new URL(
    `../template/scripts/${GITHUB_RELEASE}.mjs`, import.meta.url
));

export const STORES = ['ios', 'android'];
const STORE_PUSHES = STORES.map(store => `push ${store}`);

const SERVER = 'server';
const PIECE_TARGETS = {
    api: 'builds the API',
    site: 'builds the public site',
    admin: 'builds the admin webapp',
    mcp: 'builds the MCP server'
};
const SERVER_TARGETS = [SERVER, ...Object.keys(PIECE_TARGETS)];

function appsToRelease(manifest) {
    if (!manifest?.details) {
        return [];
    }
    const hasApp = manifest.preset === ADOPTED
        || detailsFromManifest(manifest).components.mobile;
    return hasApp ? mobileApps(manifest.details) : [];
}

function releaseTargets() {
    const projectDir = findProject('.');
    const apps = appsToRelease(projectDir && readManifest(projectDir));
    const pieces = projectDir ? serverPieces(projectDir) : [];
    const which = apps.length > 1
        ? `--app <${apps.map(({ name }) => name).join('|')}|all>`
        : '';
    return [
        ...(apps.length ? [{
            name: 'mobile',
            args: '[flags]',
            about: 'the stores: review, tag, GitHub',
            more: which
        }] : []),
        {
            name: 'github',
            args: '[version] [flags]',
            about: 'a version on GitHub',
            more: which
        },
        ...(pieces.length ? [{
            name: SERVER,
            args: '',
            about: `builds ${pieces.length > 1 ? 'every piece' : 'it'} `
                + 'for the server'
        }] : []),
        ...pieces.map(name => ({
            name, args: '', about: PIECE_TARGETS[name]
        }))
    ];
}

function showReleaseTargets() {
    const projectDir = findProject('.');
    const targets = releaseTargets();
    const { name } = (projectDir && readManifest(projectDir).details) || {};
    console.log(green.bold(projectDir
        ? `${name ?? path.basename(projectDir)} can release:`
        : 'Outside a project, a release is:'));
    for (const { name: target, args, about, more } of targets) {
        const gap = ' '.repeat(26 - target.length - args.length);
        console.log(`  umpordez release ${target} ${dim(args)}${gap}`
            + dim(about));
        if (more) {
            console.log(`      ${dim(more)}`);
        }
    }
    console.log('');
    if (targets.some(target => target.name === SERVER)) {
        console.log(dim('  A piece of the server is built and pushed from '
            + 'here, and the end\n  says what to run on the server.'));
    }
    console.log(dim('  umpordez release <target> --help  what one takes'));
}

export function runRelease(command, args) {
    return eachApp(args, (rest, env) =>
        startRelease(command, rest, env));
}

function startRelease(command, args, env) {
    const [name, ...always] = RELEASE_SCRIPTS[command];
    const projectDir = findProject('.');
    if (projectDir && !scriptsOf(projectDir).some(s => s.name === name)) {
        console.log(red(`This project has no ${name} script yet.`));
        console.log(dim('  With the store kit: umpordez update'));
        console.log(dim('  Without it:         umpordez add store'));
        console.log(dim('  Not made by umpordez, or long ago: umpordez adopt'));
        return 1;
    }
    return startScript(name, [...always, ...args], '.', env);
}

function runGithubRelease(args) {
    const projectDir = findProject('.');
    const own = path.join(
        projectDir ?? '', 'scripts', `${GITHUB_RELEASE}.mjs`
    );
    const file = projectDir && fs.existsSync(own)
        ? own : BUNDLED_GITHUB_RELEASE;
    const start = (rest, env) => runProgram(
        GITHUB_RELEASE, [process.execPath, file, ...rest],
        { cwd: projectDir ?? process.cwd(), env }
    );
    return projectDir
        ? eachApp(args, start)
        : start(args, process.env);
}

export function pushStores(args) {
    return eachApp(args, (rest, env) => pushBoth(rest, env));
}

function pushBoth(args, env) {
    if (args.length) {
        console.log(red('push with no store takes no flag: '
            + args.join(' ')));
        console.log(dim('  For one store, with its flags: umpordez '
            + 'push ios, umpordez push android'));
        return 1;
    }
    const failed = STORE_PUSHES.findIndex(command => {
        console.log(green.bold(`\n==> umpordez ${command}`));
        return startRelease(command, [], env) !== 0;
    });
    console.log('');
    for (const [i, command] of STORE_PUSHES.entries()) {
        if (failed === -1 || i < failed) {
            console.log(green(`  ${command}: sent`));
            continue;
        }
        console.log(red(i === failed
            ? `  ${command}: FAILED, the reason is above`
            : `  ${command}: not started, nothing was sent`));
    }
    if (failed === -1) {
        return 0;
    }
    console.log(dim(`  Once it is fixed: ${STORE_PUSHES.slice(failed)
        .map(command => `umpordez ${command}`).join(' && ')}`));
    return 1;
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
            stopWithHelp(
                `release ${target} takes no argument: ${args.join(' ')}`
            );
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

export function release([target, ...args]) {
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
