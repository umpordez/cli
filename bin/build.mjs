import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';

const START_SCRIPT = `const { pathToFileURL } = require('node:url');
import(pathToFileURL(process.argv[1]).href).catch(err => {
    console.error(err);
    process.exit(1);
});
`;
const TARGETS = {
    'macos-arm64': { node: 'darwin-arm64', os: 'darwin', cpu: 'arm64' },
    'macos-x64': { node: 'darwin-x64', os: 'darwin', cpu: 'x64' },
    'linux-x64': { node: 'linux-x64', os: 'linux', cpu: 'x64' },
    'linux-arm64': { node: 'linux-arm64', os: 'linux', cpu: 'arm64' },
    'windows-x64': { node: 'win-x64', os: 'win32', cpu: 'x64' }
};
const NODE_URL = `https://nodejs.org/dist/${process.version}`;

const root = path.join(import.meta.dirname, '..');
const out = path.join(root, 'executables');
const { name, version, bin } = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
);

const asked = process.argv.slice(2);
const targets = asked.length ? asked : Object.keys(TARGETS);
const unknown = targets.filter(target => !Object.hasOwn(TARGETS, target));
if (unknown.length) {
    throw new Error(
        `No target ${unknown.join()}. There are ${Object.keys(TARGETS).join()}`
    );
}

function run(command, args, options) {
    execFileSync(command, args, { stdio: 'inherit', ...options });
}

function filesIn(folder) {
    return fs.readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => path.join(entry.parentPath, entry.name))
        .sort();
}

function pack(folder) {
    const files = filesIn(folder);
    const index = Buffer.from(JSON.stringify(files.map(file => {
        const { size, mode } = fs.statSync(file);
        const rel = path.relative(folder, file).split(path.sep).join('/');
        return [rel, size, mode & 0o777];
    })));
    const length = Buffer.alloc(4);
    length.writeUInt32LE(index.length);
    return zstdCompressSync(
        Buffer.concat([length, index, ...files.map(f => fs.readFileSync(f))]),
        { params: { [constants.ZSTD_c_compressionLevel]: 19 } }
    );
}

async function get(file) {
    const response = await fetch(`${NODE_URL}/${file}`);
    if (!response.ok) {
        throw new Error(`${NODE_URL}/${file}: ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
}

async function nodeFor(system, folder) {
    const isWindows = system.startsWith('win');
    const release = `node-${process.version}-${system}`;
    const file = isWindows ? `${system}/node.exe` : `${release}.tar.gz`;
    const data = await get(file);
    const sum = createHash('sha256').update(data).digest('hex');
    if (!sums.includes(`${sum}  ${file}`)) {
        throw new Error(`${file} is not the one Node.js published`);
    }
    const saved = path.join(folder, path.basename(file));
    fs.writeFileSync(saved, data);
    if (isWindows) {
        return saved;
    }
    run('tar', ['-xzf', saved, '-C', folder, `${release}/bin/node`]);
    return path.join(folder, release, 'bin/node');
}

function sign(file) {
    if (process.platform === 'darwin') {
        run('codesign', ['--force', '--sign', '-', file]);
    } else {
        run('rcodesign', ['sign', file]);
    }
}

function install({ os: system, cpu }, folder) {
    const app = path.join(folder, 'app');
    fs.mkdirSync(app);
    fs.writeFileSync(path.join(app, 'package.json'), '{"private":true}');
    run('npm', [
        'install', '--omit=dev', '--no-audit', '--no-fund', '--no-bin-links',
        `--os=${system}`, `--cpu=${cpu}`, '--libc=glibc',
        path.join(work, `${name}-${version}.tgz`)
    ], { cwd: app });
    fs.writeFileSync(path.join(app, 'start.cjs'), START_SCRIPT);
    return pack(app);
}

function build(target, node) {
    const isWindows = TARGETS[target].os === 'win32';
    const folder = path.join(work, target);
    const at = file => path.join(folder, file);
    const files = install(TARGETS[target], folder);
    const hash = createHash('sha256').update(files).digest('hex').slice(0, 8);
    fs.writeFileSync(at('files'), files);
    fs.writeFileSync(at('about.json'), JSON.stringify({
        name,
        id: `${version}-${hash}`,
        entry: path.posix.join('node_modules', name, bin[name])
    }));
    const program = isWindows ? `${name}.exe` : name;
    fs.writeFileSync(at('sea.json'), JSON.stringify({
        main: path.join(import.meta.dirname, 'launcher.cjs'),
        executable: node,
        output: at(program),
        disableExperimentalSEAWarning: true,
        assets: { files: at('files'), 'about.json': at('about.json') }
    }));
    run(process.execPath, ['--build-sea', at('sea.json')]);
    if (TARGETS[target].os === 'darwin') {
        sign(at(program));
    }
    fs.chmodSync(at(program), 0o755);
    const archive = path.join(
        out, `${name}-${target}${isWindows ? '.zip' : '.tar.gz'}`
    );
    if (isWindows) {
        fs.rmSync(archive, { force: true });
        run('zip', ['-qj', archive, at(program)]);
    } else {
        run('tar', ['-czf', archive, '-C', folder, program]);
    }
    fs.rmSync(folder, { recursive: true });
    console.log(archive);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'executable-'));
fs.mkdirSync(out, { recursive: true });
run('npm', ['pack', '--pack-destination', work], { cwd: root });
const sums = (await get('SHASUMS256.txt')).toString().split('\n');
const nodes = await Promise.all(targets.map(target => {
    const folder = path.join(work, target);
    fs.mkdirSync(folder);
    return nodeFor(TARGETS[target].node, folder);
}));
targets.forEach((target, index) => build(target, nodes[index]));
fs.rmSync(work, { recursive: true });
