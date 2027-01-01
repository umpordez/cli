import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertHas, assertLacks } from './assert-text.mjs';
import { makeTempFolder } from './temp-folder.mjs';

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
    const dir = makeTempFolder('builds');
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
        assertHas(builds(out), 'No remote yet');
        assert.equal(git(out, 'log', '--format=%s'), 'builds: start');
    });
});

describe('push builds', () => {
    const push = (...args) => execFileSync(
        'node', [CLI, 'push', 'builds', ...args],
        { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }
    ).toString();
    const refused = (args, why) => assert.throws(
        () => push(...args), err => why.test(String(err.stdout))
    );

    it('sends a build that did not reach the remote, and its tag', () => {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'builds');
        builds(out, remote);
        fs.writeFileSync(path.join(out, 'build-number'), '3');
        git(out, 'commit', '-qam', 'build: #3');
        git(out, 'tag', '-a', '3', '-m', '#3');

        assertHas(push(out), 'Build #3 is on ');
        assert.equal(
            git(remote, 'rev-parse', 'main'), git(out, 'rev-parse', 'HEAD')
        );
        assert.equal(git(remote, 'tag'), '3');
        assertHas(push(out), 'Build #3 is on ');
    });

    it('says how to add a remote when there is none', () => {
        const { dir } = scratch();
        const out = path.join(dir, 'builds');
        builds(out);
        refused([out], /No remote yet/);
    });

    it('refuses a folder with no build, and a second path', () => {
        const { dir } = scratch();
        refused([path.join(dir, 'nothing')], /No build in /);
        refused([dir, dir], /Usage: umpordez push builds/);
    });

    it('has a help of its own', () => {
        assertHas(push('--help'), 'with no new one');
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
            'package-lock.json': JSON.stringify({
                name: 'x-mcp', lockfileVersion: 3, packages: {}
            }),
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

    function siteAt(folder, scripts) {
        const { dir, remote } = scratch();
        const out = path.join(dir, 'builds');
        builds(out, remote);
        const site = path.join(dir, 'app', folder);
        fs.mkdirSync(path.join(site, 'views'), { recursive: true });
        fs.writeFileSync(path.join(site, 'views/home.ejs'), 'hi');
        fs.writeFileSync(path.join(site, 'package.json'), JSON.stringify({
            name: 'x-site', scripts
        }));
        const build = () => execFileSync(
            'node', [CLI, 'build', path.join(dir, 'app'), out],
            { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }
        ).toString();
        return { out, build };
    }
    const SITE_SCRIPTS = {
        build: 'mkdir -p build && echo built > build/app.js',
        start: 'node app.js'
    };

    it('a site at the root of the project stays at the root', () => {
        const { out, build } = siteAt('site', SITE_SCRIPTS);
        fs.mkdirSync(path.join(out, 'site/node_modules/ejs'), {
            recursive: true
        });
        fs.writeFileSync(path.join(out, 'site/.env'), 'PORT=1');
        fs.writeFileSync(path.join(out, 'site/old.js'), 'gone');
        assert.match(build(), /Site UI:.*builds\/site/);
        assert.deepEqual(fs.readdirSync(path.join(out, 'site')).sort(), [
            '.env', 'app.js', 'node_modules', 'package.json', 'views'
        ]);
        assert.equal(
            fs.readFileSync(path.join(out, 'site/.env'), 'utf-8'), 'PORT=1'
        );
        assert.ok(!fs.existsSync(path.join(out, 'ui')));
        assert.ok(git(out, 'ls-files').split('\n')
            .includes('site/views/home.ejs'));
    });

    it('a site folder that no server runs is not a piece', () => {
        const { build } = siteAt('site', { build: 'exit 1' });
        assert.throws(build,
            err => /Nothing to build/.test(String(err.stdout)));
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
            assertHas(said, 'Saved in .umpordez/manifest.json');
            assert.deepEqual(manifest(), {
                ...before, details: { ...before.details, buildsRepo: URL }
            });
            assert.ok(fs.existsSync(path.join(dir, 'builds/build-number')));

            fs.rmSync(path.join(dir, 'builds'), { recursive: true });
            assertLacks(umpordez(['builds']), 'Saved in');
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

        function pieces() {
            const made = project({
                components: { server: true, site: true, adminUi: true }
            });
            const { dir, app } = made;
            const out = path.join(dir, 'builds');
            const write = (rel, text) => {
                fs.mkdirSync(path.dirname(path.join(app, rel)), {
                    recursive: true
                });
                fs.writeFileSync(path.join(app, rel), text);
            };
            write('server/package.json', JSON.stringify({
                name: 'x', files: ['dist'], scripts: {
                    build: 'mkdir -p dist && cp ../stamp dist/a.js'
                }
            }));
            write('ui/site/package.json', JSON.stringify({
                name: 'y', scripts: {
                    build: 'mkdir -p build && cp ../../stamp build/a.js'
                }
            }));
            write('scripts/deploy/deploy.sh', '');
            write('.gitignore', 'dist\nbuild\n');
            const stamp = text => write('stamp', text);
            const built = rel => fs.readFileSync(path.join(out, rel), 'utf-8');
            const number = () => built('build-number');
            stamp('one');
            made.umpordez(['builds', URL]);
            return { ...made, out, stamp, built, number };
        }

        function withDependency(app, dir, text, more = {}) {
            const source = path.join(dir, 'tiny/package');
            fs.mkdirSync(source, { recursive: true });
            fs.writeFileSync(path.join(source, 'index.js'), text);
            fs.writeFileSync(path.join(source, 'package.json'),
                JSON.stringify({ name: 'tiny', version: '1.0.0', ...more }));
            execFileSync('tar', ['-czf', path.join(dir, 'tiny.tgz'),
                '-C', path.join(dir, 'tiny'), 'package']);
            const file = path.join(app, 'server/package.json');
            fs.writeFileSync(file, JSON.stringify({
                ...JSON.parse(fs.readFileSync(file, 'utf-8')),
                dependencies: { tiny: 'file:../../tiny.tgz' }
            }));
            fs.rmSync(path.join(app, 'server/package-lock.json'), {
                force: true
            });
            execFileSync('npm', ['install', '--package-lock-only',
                '--offline', '--no-audit', '--no-fund'], {
                cwd: path.join(app, 'server'), stdio: 'pipe'
            });
        }

        it('a build carries its dependencies, installed when the lockfile '
            + 'moved', () => {
            const { dir, app, out, umpordez, built } = pieces();
            const tiny = 'server/node_modules/tiny/index.js';
            fs.appendFileSync(path.join(out, '.gitignore'), 'node_modules\n');
            withDependency(app, dir, 'one');
            assertHas(umpordez(['build']), 'Installing Server dependencies');
            assert.equal(git(out, 'show', `1:${tiny}`), 'one');

            assertLacks(umpordez(['build']), 'Installing');
            fs.rmSync(path.join(out, 'server/node_modules'), {
                recursive: true
            });
            withDependency(app, dir, 'two');
            assertHas(umpordez(['build']), 'Installing Server dependencies');
            assert.equal(built(tiny), 'two');
            assert.equal(git(out, 'show', `3:${tiny}`), 'two');
            assert.equal(git(out, 'show', `2:${tiny}`), 'one');
            assert.equal(git(out, 'status', '--porcelain'), '');
        });

        it('a package made for one processor waits for the one of the '
            + 'server', () => {
            const { dir, app, umpordez, number } = pieces();
            withDependency(app, dir, 'one', { cpu: ['x64', 'arm64'] });
            assert.throws(() => umpordez(['build']),
                err => /tiny: made for one processor/
                    .test(String(err.stdout)));
            assert.equal(number(), '0');
            process.env.npm_config_cpu = 'x64';
            try {
                umpordez(['build']);
            } finally {
                delete process.env.npm_config_cpu;
            }
            assert.equal(number(), '1');
        });

        it('a build that would lose the modules of another piece is '
            + 'refused', () => {
            const { out, umpordez, number } = pieces();
            umpordez(['build']);
            fs.rmSync(path.join(out, 'ui/site/node_modules'), {
                recursive: true
            });
            assert.throws(() => umpordez(['build', '--only', 'api']),
                err => /would delete 1 file/.test(String(err.stdout)));
            assert.equal(number(), '1');
            umpordez(['build']);
            assert.equal(number(), '2');
        });

        it('--only builds one piece, and the others stay', () => {
            const { out, umpordez, stamp, built, number } = pieces();
            umpordez(['build']);
            stamp('two');
            const said = umpordez(['build', '--only', 'api']);
            assert.equal(built('server/dist/a.js'), 'two');
            assert.equal(built('ui/site/a.js'), 'one');
            assert.equal(number(), '2');
            assert.equal(git(out, 'log', '-1', '--format=%s'), 'build: #2');
            assert.equal(
                git(out, 'show', '--format=', '--name-only', '2^{commit}'),
                'build-number\nserver/dist/a.js'
            );
            assertHas(said, 'Server:');
            assertLacks(said, 'Site UI');
            assertHas(said, 'server: ./scripts/deploy/deploy.sh --only api');

            stamp('three');
            umpordez(['build', '--only', 'site']);
            assert.equal(built('server/dist/a.js'), 'two');
            assert.equal(built('ui/site/a.js'), 'three');
            assert.equal(number(), '3');
            assertHas(umpordez(['build']),
                'on the server: ./scripts/deploy/deploy.sh\n');
        });

        it('--only refuses a piece the project does not have', () => {
            const { umpordez, number } = pieces();
            for (const piece of ['admin', 'mcp', 'mobile']) {
                assert.throws(
                    () => umpordez(['build', '--only', piece]),
                    err => String(err.stdout)
                        .includes('--only takes: api, site\n'),
                    piece
                );
            }
            assert.throws(() => umpordez(['build', '--only']),
                err => /--only needs a piece/.test(String(err.stdout)));
            assert.throws(() => umpordez(['build', '--all']),
                err => /Unknown flag: --all/.test(String(err.stdout)));
            assert.equal(number(), '0');
        });

        it('release builds a piece, and says what is left', () => {
            const { app, umpordez, stamp, built, number } = pieces();
            const one = umpordez(['release', 'server']);
            assert.equal(number(), '1');
            assert.equal(built('ui/site/a.js'), 'one');
            assert.ok(one.includes('  On the server:\n    cd /apps/app/app '
                + '&& git pull && ./scripts/deploy/deploy.sh\n'));

            stamp('two');
            const two = umpordez(['release', 'api'], URL,
                path.join(app, 'server'));
            assert.equal(number(), '2');
            assert.equal(built('server/dist/a.js'), 'two');
            assert.equal(built('ui/site/a.js'), 'one');
            assert.ok(two.includes('  On the server:\n    cd /apps/app/app '
                + '&& git pull && ./scripts/deploy/deploy.sh --only api\n'));
            assertLacks(two, 'The project has');

            assert.throws(() => umpordez(['release', 'admin']),
                err => /has no admin[^]*umpordez add admin/
                    .test(String(err.stdout)));
            assert.equal(number(), '2');
        });

        it('release says when the server would pull an older project', () => {
            const { dir, app, umpordez } = pieces();
            const warned = () => /The project has (.*): the server pulls it/
                .exec(umpordez(['release', 'site']))?.[1];
            git(app, 'init', '-q', '-b', 'main');
            git(app, 'add', '.');
            git(app, 'commit', '-qm', 'start');
            assert.equal(warned(), 'a branch that is on no remote');

            const origin = path.join(dir, 'project.git');
            execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
            git(app, 'remote', 'add', 'origin', origin);
            git(app, 'push', '-qu', 'origin', 'main');
            assert.equal(warned(), undefined);

            fs.writeFileSync(path.join(app, 'stamp'), 'two');
            assert.equal(warned(), '1 uncommitted path(s)');
            git(app, 'commit', '-qam', 'two');
            fs.writeFileSync(path.join(app, 'notes'), '');
            assert.equal(warned(),
                '1 commit(s) not pushed and 1 uncommitted path(s)');
        });

        it('never saves an address with a token, nor replaces one', () => {
            const secret = 'https://me:s3cret@example.com/me/builds.git';
            const token = project();
            token.umpordez(['builds', secret], secret);
            assert.ok(!JSON.stringify(token.manifest()).includes('s3cret'));

            const other = project({ buildsRepo: 'git@example.com:me/b.git' });
            assertHas(other.umpordez(['builds', URL]), 'The project says');
            assert.equal(other.manifest().details.buildsRepo,
                'git@example.com:me/b.git');
        });
    });
});
