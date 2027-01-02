import { execFileSync, spawnSync } from 'node:child_process';

const QUIET_OPTIONS = {
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024
};

export function git(args, cwd) {
    return execFileSync('git', args, { cwd, ...QUIET_OPTIONS })
        .toString().trim();
}

export function tryGit(args, cwd) {
    const { status, stdout } = spawnSync(
        'git', args, { cwd, ...QUIET_OPTIONS }
    );
    return status === 0 ? stdout.toString().trim() : null;
}

export function showGit(args, cwd) {
    execFileSync('git', args, { cwd, stdio: 'inherit' });
}

export function isGitOk(args, cwd) {
    return spawnSync('git', args, { cwd, stdio: 'inherit' }).status === 0;
}

export function hasCommits(dir) {
    return tryGit(['rev-parse', '--verify', 'HEAD'], dir) !== null;
}

export function countUncommitted(dir) {
    return (tryGit(['status', '--porcelain'], dir) ?? '')
        .split('\n').filter(Boolean).length;
}

export function isGitUrl(text) {
    return /^(\w+:\/\/|[\w.-]+@[^/]+:)/.test(text ?? '');
}
