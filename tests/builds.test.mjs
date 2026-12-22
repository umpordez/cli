import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const IDENTITY = {
    GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@localhost',
    GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@localhost'
};

function git(dir, ...args) {
    return execFileSync('git', ['-C', dir, ...args], {
        env: { ...process.env, ...IDENTITY }
    }).toString().trim();
}

function builds(...args) {
    return execFileSync('node', [CLI, 'builds', ...args], {
        env: { ...process.env, ...IDENTITY }, stdio: 'pipe'
    }).toString();
}

function scratch() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-builds-'));
    const remote = path.join(dir, 'remote.git');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
    return { dir, remote };
}

describe('builds', () => {
    it('starts a repository, with a first commit on the remote', () => {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'project', 'builds');
        builds(out, remote);

        assert.equal(fs.readFileSync(
            path.join(out, 'build-number'), 'utf-8'
        ), '0');
        const ignored = fs.readFileSync(
            path.join(out, '.gitignore'), 'utf-8'
        ).split('\n');
        assert.ok(ignored.includes('.env'));
        assert.ok(ignored.includes('.DS_Store'));
        assert.ok(fs.existsSync(path.join(out, 'README.md')));
        assert.equal(
            git(remote, 'rev-parse', 'main'), git(out, 'rev-parse', 'HEAD')
        );
    });

    it('changes nothing when it runs again', () => {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'builds');
        builds(out, remote);
        const before = git(out, 'rev-parse', 'HEAD');
        builds(out);
        assert.equal(git(out, 'rev-parse', 'HEAD'), before);
    });

    it('takes the builds that are already on the remote', () => {
        const { dir, remote } = scratch();
        const first = path.join(dir, 'one', 'builds');
        builds(first, remote);
        fs.writeFileSync(path.join(first, 'build-number'), '7');
        git(first, 'commit', '-qam', 'build: #7');
        git(first, 'push', '-q');

        const second = path.join(dir, 'two', 'builds');
        builds(second, remote);
        assert.equal(fs.readFileSync(
            path.join(second, 'build-number'), 'utf-8'
        ), '7');
        assert.equal(
            git(second, 'rev-parse', 'HEAD'), git(first, 'rev-parse', 'HEAD')
        );
    });

    it('works with no remote, and says so', () => {
        const { dir } = scratch();
        const out = path.join(dir, 'builds');
        assert.match(builds(out), /No remote yet/);
        assert.equal(git(out, 'log', '--format=%s'), 'builds: start');
    });
});

describe('build', () => {
    it('refuses a project with nothing to build, and spends no number', () => {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'builds');
        builds(out, remote);
        const app = path.join(dir, 'app');
        fs.mkdirSync(path.join(app, 'mobile'), { recursive: true });

        assert.throws(() => execFileSync(
            'node', [CLI, 'build', app, out], { stdio: 'pipe' }
        ), err => /Nothing to build/.test(String(err.stdout)));
        assert.equal(fs.readFileSync(
            path.join(out, 'build-number'), 'utf-8'
        ), '0');
        assert.equal(git(out, 'log', '--format=%s'), 'builds: start');
    });
});
