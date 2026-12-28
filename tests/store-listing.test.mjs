import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-listing-'));
const project = path.join(root, 'project');
const app = path.join(project, 'mobile', 'lister');
const bin = path.join(root, 'bin');
const log = path.join(root, 'sent.log');

function run(args, env = {}) {
    const { status, stdout, stderr } = spawnSync(
        'node', [CLI, 'store-listing', ...args], {
            cwd: app,
            encoding: 'utf8',
            input: '',
            env: {
                ...process.env,
                PATH: `${bin}${path.delimiter}${process.env.PATH}`,
                SENT: log,
                PUSH_EXIT: '0',
                PLAY_EXIT: '0',
                ...env
            }
        }
    );
    return { status, out: stdout + stderr };
}

const sent = () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';

function replaceTodo(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            replaceTodo(file);
        } else {
            fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
                .replaceAll('TODO', 'Texto'));
        }
    }
}

describe('store-listing', () => {
    before(() => {
        fs.mkdirSync(bin);
        fs.writeFileSync(path.join(bin, 'eas'), `#!/usr/bin/env bash
case "$1" in
    --version) echo "eas-cli/28.5.0 test" ;;
    whoami) exit "\${WHOAMI_EXIT:-0}" ;;
    *) echo "apple $*$EXPO_APPLE_TEAM_ID$EXPO_APPLE_PROVIDER_ID" >> "$SENT"; exit "$PUSH_EXIT" ;;
esac
`, { mode: 0o755 });
        execFileSync('node', [
            CLI, 'create', '--preset', 'local', '--name', 'Lister',
            '--out', project, '--yes'
        ], { stdio: 'pipe' });
        execFileSync(
            'node', [CLI, 'add', 'store', project, '--yes'],
            { stdio: 'pipe' }
        );
        const play = path.join(project, 'scripts/store/play-listing.mjs');
        fs.renameSync(play, path.join(project, 'real-play-listing.mjs'));
        fs.writeFileSync(play, `import fs from 'node:fs';
const arg = process.argv[2] ?? 'send';
console.log('play ' + arg);
if (arg === 'send') {
    fs.appendFileSync(process.env.SENT, 'play\\n');
    process.exit(Number(process.env.PLAY_EXIT));
}
`);
    });

    beforeEach(() => fs.rmSync(log, { force: true }));

    it('stops on a starter text', () => {
        const { status, out } = run(['--yes']);
        assert.equal(status, 1);
        assert.match(out, /Still says TODO/);
        assert.equal(sent(), '');
        replaceTodo(path.join(app, 'fastlane'));
        const config = path.join(app, 'store.config.json');
        fs.writeFileSync(config, fs.readFileSync(config, 'utf8')
            .replaceAll('TODO', 'Texto'));
    });

    it('needs the Play key only for Play', () => {
        const both = run(['--yes']);
        assert.equal(both.status, 1);
        assert.match(both.out, /No Google Play key/);
        assert.equal(sent(), '');
        assert.equal(run(['--ios', '--yes']).status, 0);
        assert.equal(sent(), 'apple metadata:push\n');
        fs.writeFileSync(path.join(app, 'google-play-key.json'), '{}');
    });

    it('sends to both, or to the one asked for', () => {
        assert.equal(run(['--yes']).status, 0);
        assert.equal(sent(), 'apple metadata:push\nplay\n');
        fs.rmSync(log);
        assert.equal(run(['--android', '--yes']).status, 0);
        assert.equal(sent(), 'play\n');
    });

    it('sends nothing with --dry, --check, a wrong flag or no answer', () => {
        assert.equal(run(['--dry']).status, 0);
        assert.match(run(['--check']).out, /play --check/);
        assert.equal(run(['--yes', '--chek']).status, 1);
        assert.equal(run([]).status, 1);
        assert.equal(run(['--yes'], { WHOAMI_EXIT: '1' }).status, 1);
        assert.equal(sent(), '');
    });

    it('logs in with the team and provider of the project', () => {
        const file = path.join(app, 'package.json');
        const before = fs.readFileSync(file, 'utf8');
        fs.writeFileSync(file, JSON.stringify({
            ...JSON.parse(before),
            appleAccount: { teamId: ' TEAM', providerId: 42 }
        }));
        const { status } = run(['--ios', '--yes']);
        fs.writeFileSync(file, before);
        assert.equal(status, 0);
        assert.equal(sent(), 'apple metadata:push TEAM42\n');
    });

    it('says which store got it when one fails', () => {
        const apple = run(['--yes'], { PUSH_EXIT: '1' });
        assert.equal(apple.status, 1);
        assert.match(apple.out, /Google Play got nothing/);
        assert.equal(sent(), 'apple metadata:push\n');
        const play = run(['--yes'], { PLAY_EXIT: '1' });
        assert.equal(play.status, 1);
        assert.match(play.out, /The App Store listing was sent/);
    });
});

describe('play-listing', () => {
    const real = path.join(project, 'scripts/store/real-play.mjs');
    const google = path.join(root, 'google.mjs');
    const hashes = {};
    let locales = [];

    before(() => {
        fs.copyFileSync(path.join(project, 'real-play-listing.mjs'), real);
        const shots = path.join(app, 'screenshots', 'store', 'android');
        fs.rmSync(path.join(project, 'scripts', 'shots', 'texts.json'));
        const resvg = path.join(app, 'node_modules', '@resvg', 'resvg-js');
        fs.mkdirSync(resvg, { recursive: true });
        fs.writeFileSync(path.join(resvg, 'index.js'), `exports.Resvg =
    class { render() { return { pixels: [0, 0, 0, 0], width: 1, height: 1 }; } };
`);
        locales = fs.readdirSync(
            path.join(app, 'fastlane', 'metadata', 'android')
        ).filter(name => !name.endsWith('.json'));
        for (const locale of locales) {
            fs.mkdirSync(path.join(shots, locale), { recursive: true });
            hashes[locale] = ['1', '2'].map(name => {
                const bytes = `${locale} ${name}`;
                fs.writeFileSync(
                    path.join(shots, locale, `${name}.png`), bytes
                );
                return createHash('sha256').update(bytes).digest('hex');
            });
        }
        const { privateKey } = generateKeyPairSync('rsa', {
            modulusLength: 2048,
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
            publicKeyEncoding: { type: 'spki', format: 'pem' }
        });
        fs.writeFileSync(
            path.join(app, 'google-play-key.json'),
            JSON.stringify({
                client_email: 'a@b.c', private_key: privateKey,
                token_uri: 'https://token.test'
            })
        );
        fs.writeFileSync(google, `import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import timers from 'node:timers/promises';
const { FAIL = '', FAIL_AT = '', FAIL_TIMES = '1', SENT } = process.env;
const onPlay = JSON.parse(process.env.HASHES);
const realInterval = globalThis.setInterval;
const realTimeout = AbortSignal.timeout;
globalThis.setInterval = (work, ms) => realInterval(work, ms / 200);
AbortSignal.timeout = ms => realTimeout.call(AbortSignal, ms / 1000);
timers.setTimeout = async () => {};
syncBuiltinESMExports();
let left = Number(FAIL_TIMES);
let uploads = 0;
const never = signal => new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason)));
globalThis.fetch = async (url, { method = 'GET', body, signal } = {}) => {
    const { pathname } = new URL(url);
    fs.appendFileSync(SENT, method + ' ' + pathname + '\\n');
    const [, locale] = /listings\\/([^/]+)\\/phone/.exec(pathname) ?? [];
    const isUpload = locale && method === 'POST';
    uploads += isUpload ? 1 : 0;
    const isHit = left > 0 && (FAIL_AT === 'upload'
        ? isUpload && uploads >= 2 : FAIL_AT && pathname.endsWith(FAIL_AT));
    left -= isHit ? 1 : 0;
    if (isHit && FAIL === 'refused') {
        return new Response('no', { status: 400 });
    }
    if (isHit && FAIL === 'hung') {
        return never(signal);
    }
    if (locale && method === 'DELETE') {
        onPlay[locale] = [];
    }
    if (isUpload) {
        onPlay[locale].push(
            createHash('sha256').update(body).digest('hex')
        );
    }
    if (isHit && FAIL === 'lost') {
        throw new TypeError('fetch failed');
    }
    if (pathname.endsWith(':commit')) {
        fs.writeFileSync(SENT + '.play', JSON.stringify(onPlay));
    }
    return new Response(JSON.stringify({
        id: 'e1', access_token: 't',
        tracks: [{ track: 'internal', releases: [{ versionCodes: ['7'] }] }],
        bundles: [{ versionCode: 8 }],
        images: (onPlay[locale] ?? []).map(sha256 => ({ sha256 }))
    }));
};
`);
    });

    beforeEach(() => {
        fs.rmSync(log, { force: true });
        fs.rmSync(`${log}.play`, { force: true });
    });

    const swapped = () => ({
        ...hashes, [locales[0]]: hashes[locales[0]].toReversed()
    });

    function send(remote, env = {}, args = []) {
        const { status, stdout, stderr } = spawnSync(
            'node', ['--import', google, real, ...args], {
                encoding: 'utf8',
                env: {
                    ...process.env, SENT: log,
                    HASHES: JSON.stringify(remote), ...env
                }
            }
        );
        const lines = sent().split('\n');
        return {
            status,
            out: stdout + stderr,
            lines,
            phones: lines.filter(line => /phoneScreenshots/.test(line)
                && !line.startsWith('GET')),
            commits: lines.filter(line => line.endsWith(':commit')).length,
            drops: lines.filter(line => /^DELETE .*edits\/e1$/.test(line))
                .length
        };
    }

    const saved = () => JSON.parse(fs.readFileSync(`${log}.play`, 'utf8'));

    it('replaces on Play only the images that changed', () => {
        const same = send(hashes);
        assert.equal(same.status, 0, same.out);
        assert.deepEqual(same.phones, []);
        assert.equal(same.commits, 1);
        assert.match(sent(), /POST .*\/icon/);
        assert.match(same.out, /phone: 2 already the same on Play, skipped/);
        fs.rmSync(log);

        const [first] = locales;
        const { status, out, phones } = send(swapped());
        assert.equal(status, 0, out);
        assert.equal(phones.length, 3, phones.join('\n'));
        assert.match(phones[0], /^DELETE /);
        assert.ok(phones.every(line => line.includes(`/${first}/`)));
    });

    it('says each step before it, and what it took', () => {
        const { out } = send(swapped());
        const [first] = locales;
        const steps = [
            'up to', 'signing in', 'opening an edit', `${first} texts`,
            `${first} phone 1/2, 1 KB`, `${first} phone 2/2, 1 KB`,
            `${first} done in`, 'saving the edit', 'sent in'
        ].map(step => out.indexOf(step));
        assert.ok(steps.every(at => at !== -1), out);
        assert.deepEqual(steps, steps.toSorted((a, b) => a - b), out);
    });

    it('says whether Google Play has a build, and saves nothing', () => {
        const ask = code => send({}, {}, ['--on-play', code]);
        const [onTrack, uploaded, absent] = ['7', '8', '9'].map(ask);
        assert.equal(onTrack.status, 0, onTrack.out);
        assert.match(onTrack.out, /has versionCode 7: internal/);
        assert.equal(uploaded.status, 0);
        assert.match(uploaded.out, /has versionCode 8: uploaded/);
        assert.equal(absent.status, 3);
        assert.match(absent.out, /does not have versionCode 9/);
        assert.equal(onTrack.commits + uploaded.commits + absent.commits, 0);
    });

    it('a hung upload is named, and goes again', () => {
        const { status, out, phones } = send(
            swapped(), { FAIL: 'hung', FAIL_AT: 'upload' }
        );
        assert.equal(status, 0, out);
        assert.match(out, /still waiting for Google/);
        assert.match(out, /phone 2\/2: no answer, nothing in 240 s/);
        assert.equal(phones.length, 4, phones.join('\n'));
        assert.deepEqual(saved(), hashes);
    });

    it('an upload that arrived without an answer is not repeated', () => {
        const { status, out, phones } = send(
            swapped(), { FAIL: 'lost', FAIL_AT: 'upload' }
        );
        assert.equal(status, 0, out);
        assert.equal(phones.length, 3, phones.join('\n'));
        assert.deepEqual(saved(), hashes);
    });

    it('an upload that never goes leaves Play as it was', () => {
        for (const env of [
            { FAIL: 'hung', FAIL_TIMES: '99' }, { FAIL: 'refused' }
        ]) {
            fs.rmSync(log, { force: true });
            const { status, out, commits, drops } = send(
                swapped(), { FAIL_AT: 'upload', ...env }
            );
            assert.equal(status, 1, out);
            assert.match(out, /phone 2\/2: /);
            assert.match(out, /nothing changed on Google Play/);
            assert.equal(commits, 0);
            assert.equal(drops, 1);
        }
    });

    it('a request that is safe to repeat goes again, a few times', () => {
        const once = send(hashes, { FAIL: 'hung', FAIL_AT: '/details' });
        assert.equal(once.status, 0, once.out);
        assert.match(once.out, /nothing in 60 s, trying again \(1 of 3\)/);
        const never = send(
            hashes, { FAIL: 'hung', FAIL_AT: '/edits', FAIL_TIMES: '99' }
        );
        assert.equal(never.status, 1);
        assert.match(never.out, /\/edits: no answer/);
    });

    it('a commit with no answer is never sent twice', () => {
        for (const FAIL of ['hung', 'lost']) {
            fs.rmSync(log, { force: true });
            const { status, out, commits, drops } = send(
                hashes, { FAIL, FAIL_AT: ':commit' }
            );
            assert.equal(status, 1);
            assert.match(out, /Google may have saved it or not/);
            assert.doesNotMatch(out, /nothing changed/);
            assert.equal(commits, 1);
            assert.equal(drops, 0);
        }
    });
});
