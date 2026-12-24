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
        const play = path.join(project, 'scripts', 'play-listing.mjs');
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

    it('replaces on Play only the images that changed', () => {
        const real = path.join(project, 'scripts', 'real-play.mjs');
        fs.copyFileSync(path.join(project, 'real-play-listing.mjs'), real);
        const shots = path.join(app, 'screenshots', 'store', 'android');
        fs.rmSync(path.join(project, 'scripts', 'shots', 'texts.json'));
        const resvg = path.join(app, 'node_modules', '@resvg', 'resvg-js');
        fs.mkdirSync(resvg, { recursive: true });
        fs.writeFileSync(path.join(resvg, 'index.js'), `exports.Resvg =
    class { render() { return { pixels: [0, 0, 0, 0], width: 1, height: 1 }; } };
`);
        const locales = fs.readdirSync(
            path.join(app, 'fastlane', 'metadata', 'android')
        ).filter(name => !name.endsWith('.json'));
        const hashes = {};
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
        const key = path.join(app, 'google-play-key.json');
        fs.writeFileSync(key, JSON.stringify({
            client_email: 'a@b.c', private_key: privateKey,
            token_uri: 'https://token.test'
        }));
        const google = path.join(root, 'google.mjs');
        fs.writeFileSync(google, `import fs from 'node:fs';
const hashes = JSON.parse(process.env.HASHES);
globalThis.fetch = async (url, { method = 'GET' } = {}) => {
    const { pathname } = new URL(url);
    fs.appendFileSync(process.env.SENT, method + ' ' + pathname + '\\n');
    const [, locale] = /listings\\/([^/]+)\\/phone/.exec(pathname) ?? [];
    return new Response(JSON.stringify({
        id: 'e1', access_token: 't',
        images: (hashes[locale] ?? []).map(sha256 => ({ sha256 }))
    }));
};
`);
        const send = remote => {
            fs.rmSync(log, { force: true });
            const { status, stdout, stderr } = spawnSync(
                'node', ['--import', google, real], {
                    encoding: 'utf8',
                    env: {
                        ...process.env, SENT: log,
                        HASHES: JSON.stringify(remote)
                    }
                }
            );
            assert.equal(status, 0, stdout + stderr);
            return sent().split('\n')
                .filter(line => /phoneScreenshots/.test(line)
                    && !line.startsWith('GET'));
        };

        assert.deepEqual(send(hashes), []);
        assert.match(sent(), /:commit/);
        assert.match(sent(), /POST .*\/icon/);
        const [first] = locales;
        const swapped = {
            ...hashes, [first]: hashes[first].toReversed()
        };
        const writes = send(swapped);
        assert.equal(writes.length, 3, writes.join('\n'));
        assert.match(writes[0], /^DELETE /);
        assert.ok(writes.every(line => line.includes(`/${first}/`)));
        fs.rmSync(key);
        fs.rmSync(real);
    });
});
