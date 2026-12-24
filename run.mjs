import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { dim, green, red } from './colors.mjs';
import { findProject } from './update.mjs';

export const RELEASE_SCRIPTS = {
    'pre-release': ['pre-release'],
    archive: ['archive-ios'],
    'push-ios': ['archive-ios', '--upload'],
    'push-android': ['release-android'],
    'store-listing': ['store-listing']
};

const STORE_PUSHES = ['push-ios', 'push-android'];

const RUNNERS = { '.sh': 'bash', '.mjs': 'node', '.js': 'node' };

function scriptsOf(projectDir) {
    const dir = path.join(projectDir, 'scripts');
    if (!fs.existsSync(dir)) {
        return [];
    }
    return fs.readdirSync(dir)
        .filter(file => Object.hasOwn(RUNNERS, path.extname(file)))
        .sort()
        .map(file => ({
            file: path.join(dir, file),
            name: path.parse(file).name,
            runner: RUNNERS[path.extname(file)]
        }));
}

function shortName({ name }) {
    return name.replace(/^run-/, '');
}

function showScripts(projectDir, scripts) {
    console.log(green.bold(`Scripts of ${path.basename(projectDir)}:`));
    for (const script of scripts) {
        console.log(`  umpordez run ${shortName(script)}`);
    }
    console.log('');
    console.log(dim('  umpordez run <script> --help  what one takes'));
}

export function runScript(name, args, from = '.', cwd = findProject(from)) {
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
        { cwd, stdio: 'inherit' }
    );
    if (error) {
        console.log(red(`Could not start ${name}: ${error.message}`));
    }
    return status ?? 1;
}

export function runRelease(command, args, from = '.') {
    const [name, ...always] = RELEASE_SCRIPTS[command];
    const projectDir = findProject(from);
    if (projectDir && !scriptsOf(projectDir).some(s => s.name === name)) {
        console.log(red(`This project has no scripts/${name} yet.`));
        console.log(dim('  With the store kit: umpordez update'));
        console.log(dim('  Without it:         umpordez add store'));
        return 1;
    }
    return runScript(name, [...always, ...args], from, from);
}

export function pushStores(args, from = '.') {
    if (args.length) {
        console.log(red(`push-stores takes no flag: ${args.join(' ')}`));
        console.log(dim('  For one store, with its flags: umpordez '
            + 'push-ios, umpordez push-android'));
        return 1;
    }
    if (!findProject(from)) {
        console.log(red('Not inside an umpordez project.'));
        return 1;
    }
    const failed = STORE_PUSHES.filter(command => {
        console.log(green.bold(`\n==> umpordez ${command}`));
        return runRelease(command, [], from) !== 0;
    });
    console.log('');
    for (const command of STORE_PUSHES) {
        console.log(failed.includes(command)
            ? red(`  ${command}: failed`)
            : green(`  ${command}: sent`));
    }
    return failed.length ? 1 : 0;
}
