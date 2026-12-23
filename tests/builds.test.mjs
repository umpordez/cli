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

    it('an mcp/ folder left with no package is not a piece', () => {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'builds');
        builds(out, remote);
        const left = path.join(dir, 'app', 'mcp');
        fs.mkdirSync(path.join(left, 'node_modules'), { recursive: true });
        fs.writeFileSync(path.join(left, '.env'), 'X_MCP_TOKEN=dev');

        assert.throws(() => execFileSync(
            'node', [CLI, 'build', path.dirname(left), out],
            { stdio: 'pipe' }
        ), err => /Nothing to build/.test(String(err.stdout)));
    });

    it('an MCP server: what its package ships, and what the server '
        + 'keeps stays', () => {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'builds');
        builds(out, remote);
        const app = path.join(dir, 'app', 'mcp');
        for (const [rel, text] of Object.entries({
            'package.json': JSON.stringify({
                name: 'x-mcp',
                files: ['bin', 'dist', 'notes'],
                scripts: {
                    build: 'mkdir -p dist && echo built > dist/main.js'
                }
            }),
            'package-lock.json': '{}',
            'bin/x-mcp.cjs': '',
            'notes/welcome.txt': 'hi',
            'src/main.ts': '',
            '.env': 'X_MCP_TOKEN=dev'
        })) {
            fs.mkdirSync(path.dirname(path.join(app, rel)), {
                recursive: true
            });
            fs.writeFileSync(path.join(app, rel), text);
        }
        const built = path.join(out, 'mcp');
        fs.mkdirSync(path.join(built, 'node_modules/zod'), {
            recursive: true
        });
        fs.writeFileSync(path.join(built, '.env'), 'X_MCP_TOKEN=prod');
        fs.writeFileSync(path.join(built, 'stale.js'), '');

        const build = () => execFileSync(
            'node', [CLI, 'build', path.dirname(app), out],
            { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }
        );
        build();
        assert.deepEqual(fs.readdirSync(built).sort(), [
            '.env', 'bin', 'dist', 'node_modules', 'notes',
            'package-lock.json', 'package.json'
        ]);
        assert.equal(fs.readFileSync(
            path.join(built, 'dist/main.js'), 'utf-8'
        ), 'built\n');
        assert.equal(fs.readFileSync(
            path.join(built, '.env'), 'utf-8'
        ), 'X_MCP_TOKEN=prod');
        assert.equal(git(out, 'log', '-1', '--format=%s'), 'build: #1');
        assert.ok(git(out, 'ls-files').split('\n')
            .includes('mcp/dist/main.js'));
        assert.ok(!git(out, 'ls-files').includes('.env'));

        build();
        assert.equal(git(out, 'tag').split('\n').length, 2);
    });

    describe('inside a project', () => {
        const URL = 'git@example.com:me/app-builds.git';

        function project(details = {}) {
            const { dir, remote } = scratch();
            const app = path.join(dir, 'app');
            fs.mkdirSync(path.join(app, '.umpordez'), { recursive: true });
            fs.mkdirSync(path.join(app, 'server'));
            const file = path.join(app, '.umpordez/manifest.json');
            fs.writeFileSync(file, JSON.stringify({
                templateVersion: '1.0.0', preset: 'web',
                details: { name: 'App', slug: 'app', ...details }, files: {}
            }));
            const umpordez = (args, url = URL, cwd = app) => execFileSync(
                'node', [CLI, ...args], {
                    cwd, stdio: 'pipe', env: {
                        ...process.env, ...IDENTITY,
                        GIT_CONFIG_COUNT: '1',
                        GIT_CONFIG_KEY_0: `url.${remote}.insteadOf`,
                        GIT_CONFIG_VALUE_0: url
                    }
                }
            ).toString();
            const manifest = () => JSON.parse(fs.readFileSync(file, 'utf-8'));
            return { dir, app, remote, umpordez, manifest };
        }

        it('saves the address, and only that, then needs no path', () => {
            const { dir, app, umpordez, manifest } = project();
            const before = manifest();
            const said = umpordez(['builds', URL], URL,
                path.join(app, 'server'));
            assert.match(said, /Saved in \.umpordez\/manifest\.json/);
            assert.deepEqual(manifest(), {
                ...before, details: { ...before.details, buildsRepo: URL }
            });
            assert.ok(fs.existsSync(path.join(dir, 'builds/build-number')));

            fs.rmSync(path.join(dir, 'builds'), { recursive: true });
            assert.doesNotMatch(umpordez(['builds']), /Saved in/);
            assert.equal(git(path.join(dir, 'builds'), 'log', '--format=%s'),
                'builds: start');
        });

        it('saves another folder, from the project', () => {
            const { dir, app, umpordez, manifest } = project();
            umpordez(['builds', path.join(dir, 'out'), URL]);
            assert.equal(manifest().details.buildsDir, '../out');
            fs.writeFileSync(path.join(app, 'server/package.json'),
                JSON.stringify({
                    name: 'x', files: ['dist'],
                    scripts: { build: 'mkdir -p dist && echo 1 > dist/a.js' }
                }));
            umpordez(['build']);
            assert.ok(fs.existsSync(path.join(dir, 'out/server/dist/a.js')));
        });

        it('never saves an address with a token, nor replaces one', () => {
            const secret = 'https://me:s3cret@example.com/me/builds.git';
            const token = project();
            token.umpordez(['builds', secret], secret);
            assert.ok(!JSON.stringify(token.manifest()).includes('s3cret'));

            const other = project({ buildsRepo: 'git@example.com:me/b.git' });
            assert.match(other.umpordez(['builds', URL]), /The project says/);
            assert.equal(other.manifest().details.buildsRepo,
                'git@example.com:me/b.git');
        });
    });
});
