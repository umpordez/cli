import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const APP = 'mobile/sender';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-release-'));
const project = path.join(root, 'project');
const stores = path.join(root, 'stores.json');
const log = path.join(root, 'calls.log');
const fakeFile = path.join(root, 'stores.mjs');
const github = path.join(root, 'github.json');
const githubLog = path.join(root, 'github.log');
const bin = path.join(root, 'bin');
const at = rel => path.join(project, rel);
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, data) =>
    fs.writeFileSync(file, JSON.stringify(data, null, 4));

const env = {
    ...process.env,
    HOME: root,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    STORES: stores,
    LOG: log,
    GITHUB: github,
    GITHUB_LOG: githubLog,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    EXPO_ASC_API_KEY_PATH: path.join(root, 'key.p8'),
    EXPO_ASC_KEY_ID: 'KEY',
    EXPO_ASC_ISSUER_ID: 'ISSUER'
};

const FAKE = `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import timers from 'node:timers/promises';
timers.setTimeout = async () => {};
syncBuiltinESMExports();
const { STORES, LOG } = process.env;
const answer = (data, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(data), { status });
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const { host, pathname, searchParams } = new URL(url);
    const s = JSON.parse(fs.readFileSync(STORES, 'utf8'));
    const save = () => fs.writeFileSync(STORES, JSON.stringify(s));
    const sent = typeof body === 'string' && body.startsWith('{')
        ? JSON.parse(body) : null;
    if (method !== 'GET') {
        fs.appendFileSync(LOG, method + ' ' + pathname + '\\n');
    }
    if (s.fail && pathname.endsWith(s.fail) && method !== 'GET') {
        return answer({ errors: [{ title: 'No', detail: 'Told to fail' }] },
            409);
    }
    if (host === 'token.test') {
        return answer({ access_token: 't' });
    }
    if (host === 'androidpublisher.googleapis.com') {
        if (pathname.endsWith('/tracks')) {
            return answer({ tracks: Object.entries(s.tracks)
                .map(([track, releases]) => ({ track, releases })) });
        }
        if (pathname.endsWith('/bundles')) {
            return answer({ bundles: s.bundles });
        }
        if (method === 'PUT') {
            s.staged = sent;
            save();
        }
        if (pathname.endsWith(':commit')) {
            if (s.onlySaves && !searchParams.has('changesNotSentForReview')) {
                return answer({ e: 'set changesNotSentForReview' }, 400);
            }
            s.tracks[s.staged.track] = s.staged.releases;
            save();
        }
        return answer({ id: 'e1' });
    }
    const path = pathname.replace('/v1', '');
    if (path.endsWith('/appStoreVersions')) {
        return answer({ data: s.versions.map(v => ({
            id: v.id,
            attributes: {
                versionString: v.version, appVersionState: v.state,
                releaseType: 'MANUAL'
            },
            relationships: { build: { data: v.build && { id: v.build } } }
        })) });
    }
    if (path === '/builds') {
        const { build } = s;
        const isAsked = build
            && searchParams.get('filter[version]') === build.version;
        const state = build?.states.length > 1
            ? build.states.shift() : build?.states[0];
        save();
        return answer({ data: isAsked ? [{ id: 'b1', attributes: {
            processingState: state, expired: false,
            usesNonExemptEncryption: build.encryption ?? null
        } }] : [] });
    }
    if (path.endsWith('/appStoreVersionLocalizations')) {
        return answer({ data: Object.entries(s.notes).map(([locale, text]) =>
            ({ id: locale, attributes: { locale, whatsNew: text } })) });
    }
    if (path.startsWith('/appStoreVersionLocalizations/')) {
        s.notes[sent.data.id] = sent.data.attributes.whatsNew;
    }
    if (path.endsWith('/relationships/build')) {
        s.versions[0].build = sent.data.id;
        save();
        return answer(null, 204);
    }
    if (path === '/reviewSubmissions' && method === 'GET') {
        return answer({ data: s.submissions });
    }
    if (path.endsWith('/items')) {
        return answer({ data: s.items });
    }
    if (path.startsWith('/reviewSubmissions/') && method === 'PATCH') {
        s.versions[0].state = 'WAITING_FOR_REVIEW';
        s.submissions = [];
    }
    save();
    return answer({ data: { id: 's1' } });
};
`;

const GITHUB_RELEASE = `import fs from 'node:fs';
const { GITHUB, GITHUB_LOG, UMPORDEZ_APP_NAME: app = '' } = process.env;
const args = process.argv.slice(2);
const s = JSON.parse(fs.readFileSync(GITHUB, 'utf8'));
const tag = (app ? app + '-' : '') + 'v' + args[0];
fs.appendFileSync(GITHUB_LOG, JSON.stringify({
    args, app, cwd: fs.realpathSync(process.cwd())
}) + '\\n');
if (args.includes('--dry') && s.problem) {
    console.error('\\nNot ready:\\n\\n' + s.problem
        + '\\n\\nNothing was sent.');
    process.exit(1);
}
if (args.includes('--dry')) {
    console.log(s.released.includes(tag)
        ? '\\n' + tag + ': already there'
        : '\\n' + tag + '\\n  release  to create');
    process.exit(0);
}
if (s.fail) {
    console.error('\\n' + tag + ': gh said no');
    process.exit(1);
}
s.released.push(tag);
fs.writeFileSync(GITHUB, JSON.stringify(s));
console.log(tag + ': https://github.com/me/sender/releases/tag/' + tag);
`;

function git(...args) {
    return execFileSync(
        'git', args, { cwd: project, encoding: 'utf8', env, stdio: 'pipe' }
    ).trim();
}

function release(...args) {
    const { status, stdout, stderr } = spawnSync(
        process.execPath, [CLI, 'release', 'mobile', ...args], {
            cwd: project,
            encoding: 'utf8',
            input: '',
            env: {
                ...env,
                NODE_OPTIONS: `--import ${pathToFileURL(fakeFile)}`
            }
        }
    );
    return { status, out: stdout + stderr };
}

const githubCalls = () => fs.existsSync(githubLog)
    ? fs.readFileSync(githubLog, 'utf8').trim().split('\n').map(JSON.parse)
    : [];
const onGithub = more => writeJson(github, { released: [], ...more });

const state = () => readJson(stores);
const change = more => writeJson(stores, { ...state(), ...more });
const calls = () =>
    fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
const writes = () => calls().split('\n').filter(line =>
    line && !/^(POST \/$|POST .*\/edits$|DELETE )/.test(line));

let appleNotes = {};

function assertNothingSent({ status, out }, why) {
    assert.equal(status, 1, out);
    assert.match(out, why);
    assert.match(out, /Nothing was sent/);
    assert.deepEqual(writes(), []);
    assert.equal(git('tag', '--list', 'v*'), '');
}

describe('release', () => {
    before(() => {
        execFileSync('node', [
            CLI, 'create', '--preset', 'local', '--name', 'Sender',
            '--out', project, '--yes'
        ], { stdio: 'pipe' });
        execFileSync(
            'node', [CLI, 'add', 'store', project, '--yes'],
            { stdio: 'pipe' }
        );
        fs.writeFileSync(fakeFile, FAKE);
        fs.writeFileSync(at('scripts/github-release.mjs'), GITHUB_RELEASE);
        fs.mkdirSync(bin);
        fs.writeFileSync(
            path.join(bin, 'gh'),
            '#!/usr/bin/env bash\necho "gh $*" >> "$GITHUB_LOG.gh"\nexit 1\n',
            { mode: 0o755 }
        );
        const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        fs.writeFileSync(env.EXPO_ASC_API_KEY_PATH,
            ec.privateKey.export({ type: 'pkcs8', format: 'pem' }));
        const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
        writeJson(at(`${APP}/google-play-key.json`), {
            client_email: 'a@b.c',
            private_key: rsa.privateKey
                .export({ type: 'pkcs8', format: 'pem' }),
            token_uri: 'https://token.test/'
        });
        const eas = readJson(at(`${APP}/eas.json`));
        eas.submit.production.ios.ascAppId = '123';
        writeJson(at(`${APP}/eas.json`), eas);

        const config = readJson(at(`${APP}/store.config.json`));
        for (const [locale, info] of Object.entries(config.apple.info)) {
            info.releaseNotes = `New colors, ${locale}.`;
            appleNotes[locale] = info.releaseNotes;
        }
        writeJson(at(`${APP}/store.config.json`), config);
        const play = at(`${APP}/fastlane/metadata/android`);
        for (const locale of fs.readdirSync(play)) {
            fs.mkdirSync(
                path.join(play, locale, 'changelogs'), { recursive: true }
            );
            fs.writeFileSync(
                path.join(play, locale, 'changelogs', '1.txt'),
                `New colors, ${locale}.\n`
            );
        }
        git('init', '-q', '-b', 'main');
        git('add', '-A');
        git('commit', '-q', '-m', 'release 0.1.0');
        git('tag', 'start');
    });

    beforeEach(() => {
        git('reset', '-q', '--hard', 'start');
        for (const tag of git('tag', '--list', '*v0*').split('\n')) {
            if (tag) {
                git('tag', '-d', tag);
            }
        }
        fs.rmSync(log, { force: true });
        fs.rmSync(githubLog, { force: true });
        onGithub();
        writeJson(stores, {
            versions: [
                {
                    id: 'v1', version: '0.1.0', build: null,
                    state: 'PREPARE_FOR_SUBMISSION'
                },
                {
                    id: 'v0', version: '0.0.9', build: 'b0',
                    state: 'READY_FOR_DISTRIBUTION'
                }
            ],
            build: { version: '1', states: ['VALID'], encryption: false },
            notes: { ...appleNotes },
            submissions: [],
            items: [],
            bundles: [{ versionCode: 1 }],
            tracks: {
                internal: [{ versionCodes: ['1'], status: 'completed' }],
                production: []
            }
        });
    });

    after(() => {
        const isGhCalled = fs.existsSync(`${githubLog}.gh`);
        fs.rmSync(root, { recursive: true, force: true });
        assert.ok(!isGhCalled, 'a test reached gh');
    });

    it('puts right what differs, sends both and tags', () => {
        const [locale] = Object.keys(appleNotes);
        change({ notes: { ...appleNotes, [locale]: 'Old.' } });
        const { status, out } = release('--yes');
        assert.equal(status, 0, out);
        const now = state();
        assert.deepEqual(now.notes, appleNotes);
        assert.equal(now.versions[0].build, 'b1');
        assert.equal(now.versions[0].state, 'WAITING_FOR_REVIEW');
        const [production] = now.tracks.production;
        assert.equal(production.status, 'completed');
        assert.deepEqual(production.versionCodes, ['1']);
        assert.ok(production.releaseNotes.every(
            ({ language, text }) => text === `New colors, ${language}.`
        ));
        assert.equal(
            calls().match(/PATCH .*appStoreVersionLocalizations/g).length, 1
        );
        assert.equal(git('rev-parse', 'v0.1.0^{commit}'),
            git('rev-parse', 'start'));
        assert.doesNotMatch(out, /git push/);
        assert.match(out, /GitHub: the tag is pushed and the release v0\.1/);
        assert.match(out, /releases\/tag\/v0\.1\.0/);
        assert.match(out, /GitHub: the release v0\.1\.0 is published/);
        const start = git('rev-parse', 'start');
        assert.deepEqual(githubCalls(), [
            { args: ['0.1.0', '--at', start, '--dry'] },
            { args: ['0.1.0', '--yes'] }
        ].map(call => ({
            ...call, app: '', cwd: fs.realpathSync(project)
        })));

        fs.rmSync(log);
        const again = release('--yes');
        assert.equal(again.status, 0, again.out);
        assert.match(again.out, /GitHub: the release v0\.1\.0 is there/);
        assert.match(again.out, /Nothing left to do/);
        assert.deepEqual(writes(), []);
        assert.deepEqual(githubCalls().at(-1).args, ['0.1.0', '--dry']);
    });

    it('keeps it here with --no-github', () => {
        const { status, out } = release('--yes', '--no-github');
        assert.equal(status, 0, out);
        assert.match(out, /GitHub: nothing, --no-github/);
        assert.match(out, /git push origin v0\.1\.0/);
        assert.equal(git('tag', '--list', 'v*'), 'v0.1.0');
        assert.deepEqual(githubCalls(), []);
        assert.match(release('--no-github').out, /Nothing left to do/);
    });

    it('releases to the stores when GitHub cannot be reached', () => {
        onGithub({
            problem: 'gh is not logged in.\nRun: gh auth login'
        });
        const dry = release('--dry');
        assert.equal(dry.status, 0, dry.out);
        assert.match(dry.out, /GitHub: no release, gh is not logged in\n/);
        assert.match(dry.out, /Later: umpordez release github 0\.1\.0\n/);
        const { status, out } = release('--yes');
        assert.equal(status, 0, out);
        assert.equal(state().versions[0].state, 'WAITING_FOR_REVIEW');
        assert.match(out, /GitHub: no release, gh is not logged in\n/);
        assert.ok(githubCalls().every(({ args }) => args.includes('--dry')));
        assert.match(release('--yes').out, /Nothing left to do/);

        onGithub();
        const later = release('--yes');
        assert.equal(later.status, 0, later.out);
        assert.match(later.out, /App Store: already there/);
        assert.match(later.out, /git: v0\.1\.0 was already there/);
        assert.match(later.out, /GitHub: the release v0\.1\.0 is published/);
        assert.deepEqual(githubCalls().at(-1).args, ['0.1.0', '--yes']);
    });

    it('does not fail when GitHub refuses the release', () => {
        onGithub({ fail: true });
        const { status, out } = release('--yes');
        assert.equal(status, 0, out);
        assert.match(out, /gh said no/);
        assert.match(out, /GitHub: NOT published, the reason is above\. /);
        assert.match(out, /Later: umpordez release github 0\.1\.0\n/);
        assert.doesNotMatch(out, /Run it again/);
    });

    it('says how to get the script when the kit is an older one', () => {
        fs.rmSync(at('scripts/github-release.mjs'));
        git('commit', '-qam', 'an older kit');
        const { status, out } = release('--yes');
        assert.equal(status, 0, out);
        assert.match(out, /GitHub: no release, scripts\/github-release\.mjs /);
        assert.match(out, /umpordez update brings it, or umpordez adopt/);
        assert.deepEqual(githubCalls(), []);
    });

    it('--dry and no terminal change nothing', () => {
        const dry = release('--dry');
        assert.equal(dry.status, 0, dry.out);
        assert.match(dry.out, /to be attached/);
        assert.equal(githubCalls().length, 1);
        assert.ok(githubCalls()[0].args.includes('--dry'));
        assertNothingSent(release(), /No terminal/);
    });

    it('refuses an argument it does not know', () => {
        for (const wrong of [
            ['--andriod'], ['--rollout', '0'], ['--rollout', 'x'],
            ['--ios', '--rollout', '5'], ['--at']
        ]) {
            const { status } = release('--yes', ...wrong);
            assert.equal(status, 1, wrong.join(' '));
            assert.equal(calls(), '');
        }
    });

    it('wants everything committed', () => {
        fs.appendFileSync(at('README.md'), 'more\n');
        assertNothingSent(release('--yes'), /README\.md/);
    });

    it('asks for the commit when the app changed after it', () => {
        fs.appendFileSync(at(`${APP}/package.json`), '\n');
        git('commit', '-qam', 'a fix');
        assertNothingSent(release('--yes'), /a fix[^]*--at HEAD/);
        assert.equal(release('--yes', '--at', 'HEAD').status, 0);
        assert.equal(git('rev-parse', 'v0.1.0^{commit}'),
            git('rev-parse', 'HEAD'));
    });

    it('wants the notes here, and the version of app.json', () => {
        const file = at(`${APP}/store.config.json`);
        const config = readJson(file);
        const [locale] = Object.keys(appleNotes);
        config.apple.info[locale].releaseNotes = '';
        writeJson(file, config);
        git('commit', '-qam', 'release 0.1.0');
        assertNothingSent(
            release('--yes'), new RegExp(`App Store ${locale}`)
        );
    });

    it('sends to no store when one is not ready', () => {
        for (const [more, why] of [
            [{ build: null }, /umpordez push ios/],
            [{ versions: [] }, /has no version 0\.1\.0/],
            [{ notes: {} }, /store-listing --ios/],
            [{ build: { version: '1', states: ['INVALID'] } }, /refused/],
            [{ build: { version: '1', states: ['VALID'] } }, /encryption/],
            [{ bundles: [], tracks: {} }, /umpordez push android/],
            [{ tracks: { production: [{ versionCodes: ['9'] }] } },
                /versionCode 9, newer/],
            [{
                submissions: [{
                    id: 's0', attributes: { state: 'UNRESOLVED_ISSUES' }
                }]
            }, /refused the last submission/],
            [{
                submissions: [{
                    id: 's0', attributes: { state: 'READY_FOR_REVIEW' }
                }],
                items: [{ id: 'i', attributes: {}, relationships: {} }]
            }, /other things in it/]
        ]) {
            const before = state();
            change(more);
            assertNothingSent(release('--yes'), why);
            writeJson(stores, before);
        }
    });

    it('waits for a build Apple is processing', () => {
        change({ build: {
            version: '1', encryption: false,
            states: ['PROCESSING', 'PROCESSING', 'VALID']
        } });
        const { status, out } = release('--ios', '--yes');
        assert.equal(status, 0, out);
        assert.match(out, /Apple is processing build 1/);
        assert.deepEqual(state().tracks.production, []);
    });

    it('stops at the first that fails, and goes on from there', () => {
        change({ fail: '/reviewSubmissions/s1' });
        const first = release('--yes');
        assert.equal(first.status, 1);
        assert.match(first.out, /Told to fail/);
        assert.match(first.out, /Google Play: not started/);
        assert.equal(git('tag', '--list', 'v*'), '');

        change({ fail: '/tracks/production' });
        const second = release('--yes');
        assert.equal(second.status, 1);
        assert.match(second.out, /App Store: sent[^]*Google Play: FAILED/);
        assert.equal(git('tag', '--list', 'v*'), 'v0.1.0');

        change({ fail: null });
        const third = release('--yes');
        assert.equal(third.status, 0, third.out);
        assert.match(third.out, /App Store: already there/);
        assert.match(third.out, /Google Play: sent for review/);
    });

    it('rolls out on Google Play, and keeps who is there', () => {
        const old = { versionCodes: ['0'], status: 'completed' };
        change({ tracks: { ...state().tracks, production: [old] } });
        const some = release('--android', '--rollout', '10', '--yes');
        assert.equal(some.status, 0, some.out);
        const [mine, other] = state().tracks.production;
        assert.equal(mine.userFraction, 0.1);
        assert.equal(mine.status, 'inProgress');
        assert.deepEqual(other, old);
        assert.match(release('--android', '--yes').out, /Nothing left/);
        const all = release('--android', '--rollout', '100', '--yes');
        assert.equal(all.status, 0, all.out);
        assert.equal(state().tracks.production.length, 1);
        assert.equal(state().tracks.production[0].status, 'completed');
    });

    it('says when Google saved it without the review', () => {
        change({ onlySaves: true });
        const { status, out } = release('--android', '--yes');
        assert.equal(status, 0, out);
        assert.match(out, /NOT sent for review/);
    });

    function withoutShellKey(work, more = {}) {
        const before = { ...env };
        for (const name of Object.keys(env)) {
            if (name.startsWith('EXPO_ASC')) {
                delete env[name];
            }
        }
        Object.assign(env, more);
        try {
            work();
        } finally {
            Object.assign(env, before);
        }
    }

    it('with no key uses the login of eas, inside the project', () => {
        const eas = path.join(root, 'eas-cli');
        const login = path.join(eas, 'build/credentials/ios/appstore');
        const utils = path.join(eas, 'node_modules/@expo/apple-utils');
        for (const dir of [login, utils, path.join(eas, 'bin')]) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(path.join(eas, 'package.json'), '{}');
        fs.writeFileSync(path.join(eas, 'bin/eas'), '', { mode: 0o755 });
        fs.writeFileSync(path.join(login, 'authenticate.js'),
            `exports.authenticateAsync = async () => {
    if (process.env.NO_LOGIN) {
        throw new Error('wrong password');
    }
    return { authState: { context: { providerId: 7 } } };
};`);
        fs.writeFileSync(path.join(utils, 'index.js'), `exports.Session = {
    getSessionForProviderIdAsync: async id => ({ jar: 'jar' + id })
};
exports.getRequestClient = () => ({ request: async options => {
    if (options.jar !== 'jar7' || !options.url.includes('/iris/v1/')) {
        throw new Error('not the session');
    }
    const answer = await fetch(options.url.replace('/iris', ''), {
        method: options.method, body: options.data
    });
    return { status: answer.status, data: await answer.text() };
} });`);
        const PATH = `${path.join(eas, 'bin')}${path.delimiter}${env.PATH}`;
        withoutShellKey(() => {
            assertNothingSent(
                release('--yes'), /login of eas did not work: wrong password/
            );
        }, { PATH, NO_LOGIN: '1' });
        delete env.NO_LOGIN;
        withoutShellKey(() => {
            const { status, out } = release('--yes');
            assert.equal(status, 0, out);
            assert.match(out, /with the Apple login of eas/);
            assert.equal(state().versions[0].state, 'WAITING_FOR_REVIEW');
        }, { PATH });
    });

    it('takes the key of the project, from .env or eas.json', () => {
        const pem = fs.readFileSync(env.EXPO_ASC_API_KEY_PATH);
        const key = at(`${APP}/app-store-key.p8`);
        const dotenv = at(`${APP}/.env`);
        withoutShellKey(() => {
            fs.writeFileSync(key, pem);
            fs.writeFileSync(dotenv, 'EXPO_ASC_KEY_ID=K\n');
            assertNothingSent(release('--yes'), /half filled in/);
            fs.appendFileSync(
                dotenv, 'EXPO_ASC_API_KEY_PATH=./app-store-key.p8\n'
            );
            const fromEnv = release('--ios', '--dry');
            assert.equal(fromEnv.status, 0, fromEnv.out);
            assert.doesNotMatch(fromEnv.out, /login of eas/);
            fs.rmSync(dotenv);

            const file = at(`${APP}/eas.json`);
            const eas = readJson(file);
            Object.assign(eas.submit.production.ios, {
                ascApiKeyPath: './app-store-key.p8', ascApiKeyId: 'K'
            });
            writeJson(file, eas);
            git('commit', '-qam', 'release 0.1.0');
            const fromEas = release('--ios', '--dry');
            assert.equal(fromEas.status, 0, fromEas.out);

            const ignore = fs.readFileSync(at('.gitignore'), 'utf8');
            fs.writeFileSync(
                at('.gitignore'), ignore.replace('*.p8\n', '')
            );
            assertNothingSent(release('--yes'), /git does not ignore/);
        });
        fs.rmSync(key);
    });

    it('names the app in the tag when there is more than one', () => {
        const file = at('.umpordez/manifest.json');
        const manifest = readJson(file);
        manifest.details.mobileApps = [
            { name: 'free', dir: APP }, { name: 'pro', dir: 'mobile/pro' }
        ];
        writeJson(file, manifest);
        git('commit', '-qam', 'two apps');
        const { status, out } = release('--app', 'free', '--yes');
        assert.equal(status, 0, out);
        assert.equal(git('tag', '--list', 'free-*'), 'free-v0.1.0');
        assert.match(out, /GitHub: the release free-v0\.1\.0 is published/);
        assert.deepEqual(githubCalls().map(call => call.app), ['free', 'free']);
    });
});
