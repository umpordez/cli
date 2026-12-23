import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { dim, green, red } from './colors.mjs';
import { readManifest } from './update.mjs';

const RUNNERS = { '.sh': 'bash', '.mjs': 'node', '.js': 'node' };

function findProject(from) {
    let dir = path.resolve(from);
    while (!readManifest(dir)) {
        const parent = path.dirname(dir);
        if (parent === dir) {
            return null;
        }
        dir = parent;
    }
    return dir;
}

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

export function runScript(name, args, from = '.') {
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
        { cwd: projectDir, stdio: 'inherit' }
    );
    if (error) {
        console.log(red(`Could not start ${name}: ${error.message}`));
    }
    return status ?? 1;
}
