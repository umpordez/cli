import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const PHONE = {
    hardwareProperties: {
        deviceType: 'iPhone', reality: 'physical', udid: 'PHONE-1'
    },
    connectionProperties: {
        pairingState: 'paired', tunnelState: 'disconnected'
    }
};
const SECOND = {
    ...PHONE,
    hardwareProperties: { ...PHONE.hardwareProperties, udid: 'PHONE-2' }
};
const AWAY = {
    ...PHONE,
    connectionProperties: {
        pairingState: 'paired', tunnelState: 'unavailable'
    }
};
const WATCH = {
    ...PHONE,
    hardwareProperties: {
        ...PHONE.hardwareProperties, deviceType: 'appleWatch'
    }
};

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-run-'));
const project = path.join(root, 'project');
const inside = path.join(project, 'mobile', 'runner', 'src');
const bin = path.join(root, 'bin');

function fake(name, body) {
    fs.writeFileSync(
        path.join(bin, name), `#!/usr/bin/env bash\n${body}\n`,
        { mode: 0o755 }
    );
}

function run(args, {
    devices = [], cwd = inside, expoExit = 0, command = ['run']
} = {}) {
    const list = path.join(root, 'devices.json');
    fs.writeFileSync(list, JSON.stringify({ result: { devices } }));
    const { status, stdout, stderr } = spawnSync(
        'node', [CLI, ...command, ...args], {
            cwd,
            encoding: 'utf8',
            env: {
                ...process.env,
                PATH: `${bin}${path.delimiter}${process.env.PATH}`,
                DEVICES: list,
                EXPO_EXIT: String(expoExit)
            }
        }
    );
    const expo = stdout.split('\n').find(l => l.startsWith('npx '));
    return { status, stdout, stderr, expo };
}

describe('run', () => {
    before(() => {
        fs.mkdirSync(bin);
        fake('npx', 'echo "npx $*"\nexit "$EXPO_EXIT"');
        fake('xcrun', 'cp "$DEVICES" "${@: -1}"');
        execFileSync('node', [
            CLI, 'create', '--preset', 'local', '--name', 'Runner',
            '--out', project, '--yes'
        ], { stdio: 'pipe' });
    });

    it('installs in Release on the only iPhone, and ends', () => {
        const { status, expo, stdout } = run(
            ['ios'], { devices: [WATCH, AWAY, PHONE] }
        );
        assert.equal(status, 0);
        assert.equal(expo, 'npx expo run:ios --device PHONE-1 '
            + '--configuration Release --no-bundler');
        assert.match(stdout, /On the device in/);
    });

    it('asks which one when there are two', () => {
        const { expo } = run(['ios'], { devices: [PHONE, SECOND] });
        assert.equal(expo, 'npx expo run:ios --device '
            + '--configuration Release --no-bundler');
    });

    it('takes a name with spaces, and Debug keeps Metro', () => {
        assert.equal(
            run(['ios', '--device', 'My Phone']).expo,
            'npx expo run:ios --device My Phone '
                + '--configuration Release --no-bundler'
        );
        assert.equal(
            run(['ios', '--debug'], { devices: [PHONE] }).expo,
            'npx expo run:ios --device PHONE-1'
        );
    });

    it('goes to the simulator with no iPhone', () => {
        assert.equal(
            run(['ios'], { devices: [AWAY] }).expo, 'npx expo run:ios'
        );
        assert.equal(
            run(['ios', '--simulator'], { devices: [PHONE] }).expo,
            'npx expo run:ios'
        );
        const debug = run(['ios', '--debug']);
        assert.equal(debug.status, 1);
        assert.equal(debug.expo, undefined);
    });

    it('fails when the build fails, and does not say it is done', () => {
        const { status, stdout } = run(
            ['ios'], { devices: [PHONE], expoExit: 65 }
        );
        assert.equal(status, 65);
        assert.doesNotMatch(stdout, /On the device in/);
    });

    it('gives the flags to the script, --help included', () => {
        const { status, stdout } = run(['ios', '--help']);
        assert.equal(status, 0);
        assert.match(stdout, /run-ios: build/);
    });

    it('lists the scripts, and refuses what is not one', () => {
        const listed = run([]);
        assert.equal(listed.status, 0);
        assert.match(listed.stdout, /umpordez run ios/);
        assert.match(listed.stdout, /umpordez run bump-version/);
        assert.equal(run(['../cli']).status, 1);
        assert.equal(run(['ios'], { cwd: root }).status, 1);
    });

    it('has the release scripts as commands, with the store kit', () => {
        const without = run([], { command: ['store-listing'] });
        assert.equal(without.status, 1);
        assert.match(without.stdout, /umpordez add store/);
        execFileSync(
            'node', [CLI, 'add', 'store', project, '--yes'],
            { stdio: 'pipe' }
        );
        for (const [name, title] of [
            ['pre-release', /pre-release/], ['archive', /archive-ios/],
            ['push-ios', /archive-ios/],
            ['push-android', /release-android: build/],
            ['store-listing', /store-listing: sends/],
            ['release', /release: sends the version/]
        ]) {
            const help = run(['--help'], { command: [name] });
            assert.equal(help.status, 0, name);
            assert.match(help.stdout, title);
            const wrong = run(['--not-a-flag'], { command: [name] });
            assert.equal(wrong.status, 1, name);
            const outside = run([], { command: [name], cwd: root });
            assert.equal(outside.status, 1, name);
            assert.match(outside.stdout, /Not inside/);
        }
    });

    it('has github-release everywhere, with the copy of the CLI', () => {
        const outside = fs.mkdtempSync(path.join(root, 'outside-'));
        for (const cwd of [outside, inside]) {
            const help = run(['--help'], { command: ['github-release'], cwd });
            assert.equal(help.status, 0, help.stderr);
            assert.match(help.stdout, /^github-release: publishes/);
            const wrong = run(['--nope'], { command: ['github-release'], cwd });
            assert.equal(wrong.status, 1);
            assert.match(wrong.stderr, /Unknown argument: --nope/);
        }
        const own = path.join(project, 'scripts', 'github-release.mjs');
        const real = fs.readFileSync(own, 'utf8');
        fs.writeFileSync(own, 'console.log(JSON.stringify({ '
            + 'args: process.argv.slice(2), cwd: process.cwd(), '
            + 'app: process.env.UMPORDEZ_APP_NAME ?? null }));\n'
            + 'process.exit(7);\n');
        const mine = run(
            ['1.2.3', '--draft'], { command: ['github-release'] }
        );
        fs.writeFileSync(own, real);
        assert.equal(mine.status, 7);
        assert.deepEqual(JSON.parse(mine.stdout), {
            args: ['1.2.3', '--draft'],
            cwd: fs.realpathSync(project),
            app: null
        });
        fs.rmSync(own);
        const older = run(['--help'], { command: ['github-release'] });
        fs.writeFileSync(own, real);
        assert.equal(older.status, 0, older.stderr);
        assert.match(older.stdout, /^github-release: publishes/);
    });

    it('sends nothing to Play on a flag it does not know', () => {
        const { status, stderr } = run(['play-listing', '--chek']);
        assert.equal(status, 1);
        assert.match(stderr, /Nothing was sent/);
    });
});
