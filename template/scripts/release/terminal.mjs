import { spawnSync } from 'node:child_process';
import { accessSync, constants, readSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { REPO } from '../store/lib.mjs';

const NEW_LINE = 10;

export class Stop extends Error {
    constructor(message, next = null) {
        super(message);
        this.next = next;
    }
}

export function isInstalled(command) {
    return (process.env.PATH ?? '').split(delimiter).some(dir => {
        try {
            accessSync(join(dir, command), constants.X_OK);
            return true;
        } catch {
            return false;
        }
    });
}

export function runShowing(command, args, cwd = REPO, env = process.env) {
    const waitForChild = () => {};
    process.on('SIGINT', waitForChild);
    const { status, error } = spawnSync(command, args, {
        cwd, env, stdio: 'inherit'
    });
    process.off('SIGINT', waitForChild);
    if (error) {
        console.error(`${command}: ${error.message}`);
    }
    return status === 0;
}

export function git(...args) {
    const { status, stdout, stderr, error } = spawnSync(
        'git', args, { cwd: REPO, encoding: 'utf8' }
    );
    if (error || status !== 0) {
        throw new Stop(`git ${args[0]}: ${error?.message ?? stderr.trim()}`);
    }
    return stdout;
}

export function list(files) {
    return files.map(file => `  ${file}`).join('\n');
}

export function tryReadByte(byte) {
    try {
        return readSync(0, byte, 0, 1, null);
    } catch (err) {
        if (err.code !== 'EAGAIN') {
            throw err;
        }
        return null;
    }
}

function readByte(byte) {
    let read = tryReadByte(byte);
    while (read === null) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
        read = tryReadByte(byte);
    }
    return read;
}

export function ask(question) {
    process.stdout.write(`${question} `);
    const bytes = [];
    const byte = Buffer.alloc(1);
    let read = readByte(byte);
    while (read && byte[0] !== NEW_LINE) {
        bytes.push(byte[0]);
        read = readByte(byte);
    }
    if (!read && !bytes.length) {
        console.log('');
        return null;
    }
    return Buffer.from(bytes).toString('utf8').trim().toLowerCase();
}

export function confirm(question, options) {
    if (options.flags.has('--yes')) {
        return true;
    }
    const answer = ask(`${question} Type y or n:`);
    if (['y', 'yes', 's', 'sim'].includes(answer)) {
        return true;
    }
    return answer !== null && !['n', 'no', 'nao', 'não'].includes(answer)
        && confirm(question, options);
}
