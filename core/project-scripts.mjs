import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { dim, green, red } from './terminal.mjs';
import { findProject } from './manifest.mjs';

const RUNNERS = { '.sh': 'bash', '.mjs': 'node', '.js': 'node' };

export function scriptsOf(projectDir) {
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

export function runProgram(name, [program, ...args], { cwd, env }) {
    const { status, error } = spawnSync(
        program, args, { cwd, env, stdio: 'inherit' }
    );
    if (error) {
        console.log(red(`Could not start ${name}: ${error.message}`));
    }
    return status ?? 1;
}

export function startScript(name, args, cwd, env) {
    const projectDir = findProject('.');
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
    return runProgram(
        name, [script.runner, script.file, ...args], { cwd, env }
    );
}
