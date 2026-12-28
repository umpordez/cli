import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ADOPTED } from './adopt.mjs';
import { serverPieces } from './build.mjs';
import { dim, green, red } from '../core/colors.mjs';
import { mobileApps } from '../core/template-variables.mjs';
import {
    detailsFromManifest, findProject, readManifest
} from '../core/manifest.mjs';

export const RELEASE_SCRIPTS = {
    'pre-release': ['pre-release'],
    archive: ['archive-ios'],
    'push ios': ['archive-ios', '--upload'],
    'push android': ['release-android'],
    'store-listing': ['store-listing'],
    'release mobile': ['submit-review']
};

export const GITHUB_RELEASE = 'github-release';
const BUNDLED_GITHUB_RELEASE = fileURLToPath(new URL(
    `../template/scripts/${GITHUB_RELEASE}.mjs`, import.meta.url
));

export const STORES = ['ios', 'android'];
const STORE_PUSHES = STORES.map(store => `push ${store}`);

export const SERVER = 'server';
const PIECE_TARGETS = {
    api: 'builds the API',
    site: 'builds the public site',
    admin: 'builds the admin webapp',
    mcp: 'builds the MCP server'
};
export const SERVER_TARGETS = [SERVER, ...Object.keys(PIECE_TARGETS)];

function appsToRelease(manifest) {
    if (!manifest?.details) {
        return [];
    }
    const hasApp = manifest.preset === ADOPTED
        || detailsFromManifest(manifest).components.mobile;
    return hasApp ? mobileApps(manifest.details) : [];
}

export function releaseTargets(from = '.') {
    const projectDir = findProject(from);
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

export function showReleaseTargets(from = '.') {
    const projectDir = findProject(from);
    const targets = releaseTargets(from);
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

const RUNNERS = { '.sh': 'bash', '.mjs': 'node', '.js': 'node' };

function scriptsOf(projectDir) {
    const root = path.join(projectDir, 'scripts');
    if (!fs.existsSync(root)) {
        return [];
    }
    const folders = fs.readdirSync(root, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(({ name }) => name)
        .sort();
    return [...folders, ''].flatMap(folder =>
        fs.readdirSync(path.join(root, folder))
            .filter(file => Object.hasOwn(RUNNERS, path.extname(file)))
            .sort()
            .map(file => ({
                file: path.join(root, folder, file),
                folder,
                name: path.parse(file).name,
                runner: RUNNERS[path.extname(file)]
            })));
}

const isCommand = ({ file, folder }) =>
    !folder || fs.readFileSync(file, 'utf8').startsWith('#!');

function shortName({ name }) {
    return name.replace(/^run-/, '');
}

function showScripts(projectDir, scripts) {
    console.log(green.bold(`Scripts of ${path.basename(projectDir)}:`));
    const folders = Map.groupBy(
        scripts.filter(isCommand), ({ folder }) => folder
    );
    for (const [folder, inside] of folders) {
        console.log(dim(`\n  scripts/${folder}`));
        for (const script of inside) {
            console.log(`  umpordez run ${shortName(script)}`);
        }
    }
    console.log('');
    console.log(dim('  umpordez run <script> --help  what one takes'));
}

function takeApp(args) {
    const at = args.indexOf('--app');
    return at === -1
        ? { wanted: null, rest: args }
        : { wanted: args[at + 1] ?? '', rest: args.toSpliced(at, 2) };
}

function chooseApps(projectDir, wanted, from) {
    const apps = mobileApps(readManifest(projectDir).details ?? {});
    if (wanted === 'all') {
        return apps;
    }
    if (wanted !== null) {
        return apps.filter(({ name }) => name === wanted);
    }
    const here = path.relative(projectDir, path.resolve(from))
        .split(path.sep).join('/');
    const inside = apps.filter(({ dir }) => `${here}/`.startsWith(`${dir}/`));
    return inside.length ? inside : apps.length === 1 ? apps : [];
}

function appEnv({ name, dir, changelog }, isOneOfMany) {
    return {
        ...process.env,
        UMPORDEZ_APP: dir,
        ...(isOneOfMany ? { UMPORDEZ_APP_NAME: name } : {}),
        ...(changelog ? { UMPORDEZ_CHANGELOG: changelog } : {})
    };
}

function eachApp(args, from, work) {
    const projectDir = findProject(from);
    if (!projectDir) {
        console.log(red('Not inside an umpordez project.'));
        return 1;
    }
    const { wanted, rest } = takeApp(args);
    const isHelp = rest.includes('--help') || rest.includes('-h');
    const all = mobileApps(readManifest(projectDir).details ?? {});
    const apps = isHelp ? all.slice(0, 1)
        : chooseApps(projectDir, wanted, from);
    if (!apps.length) {
        console.log(red(wanted === null
            ? 'This project has more than one app. Which one?'
            : `No app called ${wanted || '(nothing)'} here.`));
        for (const { name, dir } of all) {
            console.log(`  --app ${name}  ${dim(dir)}`);
        }
        console.log(`  --app all`);
        return 1;
    }
    if (apps.length === 1 && all.length === 1) {
        return work(rest, appEnv(apps[0], false));
    }
    const failed = apps.filter(app => {
        if (!isHelp) {
            console.log(green.bold(`\n=== ${app.name}`) + dim(` ${app.dir}`));
        }
        return work(rest, appEnv(app, all.length > 1)) !== 0;
    });
    if (apps.length > 1) {
        console.log('');
        for (const app of apps) {
            console.log(failed.includes(app)
                ? red(`  ${app.name}: failed`)
                : green(`  ${app.name}: done`));
        }
    }
    return failed.length ? 1 : 0;
}

export function runScript(name, args, from = '.', cwd = findProject(from)) {
    if (!name) {
        return startScript(name, args, from, cwd, process.env);
    }
    const { wanted } = takeApp(args);
    const projectDir = findProject(from);
    const isOfNoApp = projectDir && wanted === null
        && !chooseApps(projectDir, null, from).length;
    return isOfNoApp
        ? startScript(name, args, from, cwd, process.env)
        : eachApp(args, from, (rest, env) =>
            startScript(name, rest, from, cwd, env));
}

function startScript(name, args, from, cwd, env) {
    const projectDir = findProject(from);
    if (!projectDir) {
        console.log(red('Not inside an umpordez project.'));
        return 1;
    }
    const scripts = scriptsOf(projectDir);
    if (!name) {
        showScripts(projectDir, scripts);
        return 0;
    }
    const script = scripts.find(s => s.name === name)
        ?? scripts.find(s => shortName(s) === name);
    if (!script) {
        console.log(red(`No script called ${name} in this project.`));
        showScripts(projectDir, scripts);
        return 1;
    }
    const { status, error } = spawnSync(
        script.runner, [script.file, ...args],
        { cwd, env, stdio: 'inherit' }
    );
    if (error) {
        console.log(red(`Could not start ${name}: ${error.message}`));
    }
    return status ?? 1;
}

export function runRelease(command, args, from = '.') {
    return eachApp(args, from, (rest, env) =>
        startRelease(command, rest, from, env));
}

function startRelease(command, args, from, env) {
    const [name, ...always] = RELEASE_SCRIPTS[command];
    const projectDir = findProject(from);
    if (projectDir && !scriptsOf(projectDir).some(s => s.name === name)) {
        console.log(red(`This project has no ${name} script yet.`));
        console.log(dim('  With the store kit: umpordez update'));
        console.log(dim('  Without it:         umpordez add store'));
        console.log(dim('  Not made by umpordez, or long ago: umpordez adopt'));
        return 1;
    }
    return startScript(name, [...always, ...args], from, from, env);
}

export function runGithubRelease(args, from = '.') {
    const projectDir = findProject(from);
    const own = path.join(
        projectDir ?? '', 'scripts', `${GITHUB_RELEASE}.mjs`
    );
    const file = projectDir && fs.existsSync(own)
        ? own : BUNDLED_GITHUB_RELEASE;
    const start = (rest, env) => {
        const { status, error } = spawnSync(
            process.execPath, [file, ...rest],
            { cwd: projectDir ?? path.resolve(from), env, stdio: 'inherit' }
        );
        if (error) {
            console.log(red(
                `Could not start ${GITHUB_RELEASE}: ${error.message}`
            ));
        }
        return status ?? 1;
    };
    return projectDir
        ? eachApp(args, from, start)
        : start(args, process.env);
}

export function pushStores(args, from = '.') {
    return eachApp(args, from, (rest, env) => pushBoth(rest, from, env));
}

function pushBoth(args, from, env) {
    if (args.length) {
        console.log(red('push with no store takes no flag: '
            + args.join(' ')));
        console.log(dim('  For one store, with its flags: umpordez '
            + 'push ios, umpordez push android'));
        return 1;
    }
    const failed = STORE_PUSHES.findIndex(command => {
        console.log(green.bold(`\n==> umpordez ${command}`));
        return startRelease(command, [], from, env) !== 0;
    });
    console.log('');
    for (const [i, command] of STORE_PUSHES.entries()) {
        if (failed === -1 || i < failed) {
            console.log(green(`  ${command}: sent`));
        } else if (i === failed) {
            console.log(red(`  ${command}: FAILED, the reason is above`));
        } else {
            console.log(red(`  ${command}: not started, nothing was sent`));
        }
    }
    if (failed === -1) {
        return 0;
    }
    console.log(dim(`  Once it is fixed: ${STORE_PUSHES.slice(failed)
        .map(command => `umpordez ${command}`).join(' && ')}`));
    return 1;
}
