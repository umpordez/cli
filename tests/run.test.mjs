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
                DEVICE_LIST: list,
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
        fake('xcrun', 'cp "$DEVICE_LIST" "${@: -1}"');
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

    it('builds with Xcode when Expo needs a Simulator.app that is gone', () => {
        const app = path.join(project, 'mobile', 'runner');
        const expo = path.join(
            app, 'node_modules/@expo/cli/build/src/start/platforms/ios'
        );
        const opener = path.join(expo, 'ensureSimulatorAppRunning.js');
        const native = path.join(app, 'ios');
        fs.mkdirSync(expo, { recursive: true });
        fs.writeFileSync(opener, 'Simulator');
        fs.mkdirSync(path.join(native, 'Pods'), { recursive: true });
        fs.mkdirSync(path.join(native, 'Runner.xcworkspace'));
        fs.writeFileSync(path.join(native, 'Podfile.lock'), 'same');
        fs.writeFileSync(path.join(native, 'Pods/Manifest.lock'), 'same');
        fake('xcode-select', `echo "${root}/no-xcode"`);
        fake('plutil', 'echo com.example.runner');
        fake('xcodebuild', 'echo "error: broken"; exit "$EXPO_EXIT"');
        fake('xcrun', 'if [[ "$2 $3" == "list devices" ]]; then '
            + 'cp "$DEVICE_LIST" "${@: -1}"; else echo "xcrun $*"; fi');
        const named = {
            ...PHONE, deviceProperties: { name: 'My Phone' }
        };
        try {
            const only = run(['ios'], { devices: [named, AWAY] });
            assert.equal(only.status, 0, only.stderr);
            assert.equal(only.expo, undefined);
            assert.match(only.stdout, /install app --device PHONE-1 .*app/);
            assert.match(
                only.stdout, /launch .*PHONE-1 com\.example\.runner/
            );
            const byName = run(
                ['ios', '--device', 'My Phone'], { devices: [SECOND, named] }
            );
            assert.match(byName.stdout, /install app --device PHONE-1/);
            const two = run(['ios'], { devices: [named, SECOND] });
            assert.equal(two.status, 1);
            assert.match(two.stderr, /My Phone/);
            const broken = run(
                ['ios'], { devices: [named], expoExit: 65 }
            );
            assert.equal(broken.status, 65);
            assert.match(broken.stderr, /error: broken/);
            assert.doesNotMatch(broken.stdout, /On the device in/);

            fs.writeFileSync(opener, 'Simulator DeviceHub');
            assert.match(
                run(['ios'], { devices: [named] }).expo,
                /^npx expo run:ios --device PHONE-1/
            );
        } finally {
            fs.rmSync(path.join(app, 'node_modules'), { recursive: true });
            fs.rmSync(native, { recursive: true });
            for (const name of ['xcode-select', 'plutil', 'xcodebuild']) {
                fs.rmSync(path.join(bin, name));
            }
            fake('xcrun', 'cp "$DEVICE_LIST" "${@: -1}"');
        }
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
        assert.doesNotMatch(listed.stdout, /run lib$/m);
        assert.equal(run(['../cli']).status, 1);
        assert.equal(run(['ios'], { cwd: root }).status, 1);
    });

    it('finds a script where projects had it before the folders', () => {
        const own = path.join(project, 'scripts/older.sh');
        fs.writeFileSync(own, 'echo "older $*"\n');
        const { stdout } = run(['older', '--now']);
        fs.rmSync(own);
        assert.equal(stdout, 'older --now\n');
    });

    it('has the release scripts as commands, with the store kit', () => {
        const without = run([], { command: ['store-listing'] });
        assert.equal(without.status, 1);
        assert.match(without.stdout, /umpordez add store/);
        execFileSync(
            'node', [CLI, 'add', 'store', project, '--yes'],
            { stdio: 'pipe' }
        );
        for (const [command, title] of [
            [['pre-release'], /pre-release/], [['archive'], /archive-ios/],
            [['push', 'ios'], /archive-ios/],
            [['push', 'android'], /release-android: build/],
            [['store-listing'], /store-listing: sends/],
            [['release', 'mobile'], /^release mobile: sends the version/]
        ]) {
            const name = command.join(' ');
            const help = run(['--help'], { command });
            assert.equal(help.status, 0, name);
            assert.match(help.stdout, title);
            const wrong = run(['--not-a-flag'], { command });
            assert.equal(wrong.status, 1, name);
            const outside = run([], { command, cwd: root });
            assert.equal(outside.status, 1, name);
            assert.match(outside.stdout, /Not inside/);
        }
    });

    it('release github works everywhere, with the copy of the CLI', () => {
        const command = ['release', 'github'];
        const outside = fs.mkdtempSync(path.join(root, 'outside-'));
        for (const cwd of [outside, inside]) {
            const help = run(['--help'], { command, cwd });
            assert.equal(help.status, 0, help.stderr);
            assert.match(help.stdout, /^release github: publishes/);
            const wrong = run(['--nope'], { command, cwd });
            assert.equal(wrong.status, 1);
            assert.match(wrong.stderr, /Unknown argument: --nope/);
        }
        const own = path.join(project, 'scripts', 'github-release.mjs');
        const real = fs.readFileSync(own, 'utf8');
        fs.writeFileSync(own, 'console.log(JSON.stringify({ '
            + 'args: process.argv.slice(2), cwd: process.cwd(), '
            + 'app: process.env.UMPORDEZ_APP_NAME ?? null }));\n'
            + 'process.exit(7);\n');
        const mine = run(['1.2.3', '--draft'], { command });
        fs.writeFileSync(own, real);
        assert.equal(mine.status, 7);
        assert.deepEqual(JSON.parse(mine.stdout), {
            args: ['1.2.3', '--draft'],
            cwd: fs.realpathSync(project),
            app: null
        });
        fs.rmSync(own);
        const older = run(['--help'], { command });
        fs.writeFileSync(own, real);
        assert.equal(older.status, 0, older.stderr);
        assert.match(older.stdout, /^release github: publishes/);
    });

    it('release mobile is submit-review, with what it was given', () => {
        const own = path.join(
            project, 'scripts/release/submit-review.mjs'
        );
        const real = fs.readFileSync(own, 'utf8');
        fs.writeFileSync(own, 'console.log(JSON.stringify({ '
            + 'args: process.argv.slice(2), cwd: process.cwd(), '
            + 'app: process.env.UMPORDEZ_APP }));\nprocess.exit(3);\n');
        const sent = run(['--dry', '--ios'], {
            command: ['release', 'mobile']
        });
        fs.writeFileSync(own, real);
        assert.equal(sent.status, 3);
        assert.deepEqual(JSON.parse(sent.stdout), {
            args: ['--dry', '--ios'],
            cwd: fs.realpathSync(inside),
            app: 'mobile/runner'
        });
    });

    it('push is one store, or the two with iOS first', () => {
        const files = ['archive-ios.sh', 'release-android.sh']
            .map(name => path.join(project, 'scripts/release', name));
        const real = files.map(file => fs.readFileSync(file));
        fs.writeFileSync(files[0], 'echo "ios $* in $UMPORDEZ_APP"\n');
        fs.writeFileSync(files[1], 'echo "android $*"\nexit "${FAILS:-0}"\n');
        const push = (...args) => run(args, { command: ['push'] });
        const ios = push('ios', '--no-pods');
        const android = push('android', '--aab');
        const both = push();
        const flagged = push('--no-pods');
        const strange = push('windows');
        fs.writeFileSync(files[1], 'echo "android $*"\nexit 4\n');
        const half = push();
        files.forEach((file, i) => fs.writeFileSync(file, real[i]));

        assert.equal(ios.stdout, 'ios --upload --no-pods in mobile/runner\n');
        assert.equal(android.stdout, 'android --aab\n');
        assert.equal(both.status, 0);
        assert.match(both.stdout, /ios --upload in[^]*android \n/);
        assert.match(both.stdout, /push ios: sent\n.*push android: sent/);
        for (const refused of [flagged, strange]) {
            assert.equal(refused.status, 1);
            assert.doesNotMatch(refused.stdout, /ios --upload|android \n/);
            assert.match(refused.stdout, /umpordez push ios, umpordez push/);
        }
        assert.equal(half.status, 1);
        assert.match(half.stdout, /push ios: sent\n.*push android: FAILED/);
        assert.match(half.stdout, /fixed: umpordez push android\n/);
    });

    it('release alone lists what this project can release', () => {
        const local = run([], { command: ['release'] });
        assert.equal(local.status, 0);
        assert.equal(local.stdout, [
            'Runner can release:',
            '  umpordez release mobile [flags]             '
                + 'the stores: review, tag, GitHub',
            '  umpordez release github [version] [flags]   '
                + 'a version on GitHub',
            '',
            '  umpordez release <target> --help  what one takes',
            ''
        ].join('\n'));
        assert.equal(
            run(['--help'], { command: ['release'] }).stdout, local.stdout
        );

        const outside = run([], { command: ['release'], cwd: root });
        assert.equal(outside.status, 0);
        assert.equal(outside.stdout, [
            'Outside a project, a release is:',
            '  umpordez release github [version] [flags]   '
                + 'a version on GitHub',
            '',
            '  umpordez release <target> --help  what one takes',
            ''
        ].join('\n'));
    });

    it('lists the pieces of the server a project has', () => {
        const targets = preset => {
            const dir = path.join(root, preset);
            execFileSync('node', [
                CLI, 'create', '--preset', preset, '--name', 'Shop',
                '--out', dir, '--yes'
            ], { stdio: 'pipe' });
            const { status, stdout } = run(
                [], { command: ['release'], cwd: path.join(dir, 'server') }
            );
            assert.equal(status, 0);
            assert.match(stdout, /^Shop can release:\n/);
            assert.match(stdout, /what to run on the server/);
            return [...stdout.matchAll(
                /^ {2}umpordez release (\w+) .* {2}(.+)$/gm
            )]
                .map(([, name, about]) => [name, about]);
        };
        assert.deepEqual(targets('saas'), [
            ['mobile', 'the stores: review, tag, GitHub'],
            ['github', 'a version on GitHub'],
            ['server', 'builds every piece for the server'],
            ['api', 'builds the API'],
            ['site', 'builds the public site'],
            ['admin', 'builds the admin webapp']
        ]);
        assert.deepEqual(targets('web').map(([name]) => name), [
            'github', 'server', 'api', 'site', 'admin'
        ]);
        assert.deepEqual(targets('mcp'), [
            ['github', 'a version on GitHub'],
            ['server', 'builds it for the server'],
            ['mcp', 'builds the MCP server']
        ]);
    });

    it('refuses a target that is not one, or that is not here', () => {
        for (const target of ['stores', '--dry']) {
            const unknown = run([target], { command: ['release'] });
            assert.equal(unknown.status, 1, target);
            assert.match(unknown.stdout, /Runner can release:/);
            assert.match(unknown.stdout, /umpordez release github/);
        }
        for (const [target, grows] of [
            ['api', 'umpordez add server'], ['site', 'umpordez add site'],
            ['admin', 'umpordez add admin'], ['mcp', 'umpordez add mcp'],
            ['server', 'umpordez add server (or site, admin, mcp)']
        ]) {
            const absent = run([target], { command: ['release'] });
            assert.equal(absent.status, 1, target);
            assert.ok(absent.stdout.includes(`To have it: ${grows}\n`));
            assert.doesNotMatch(absent.stdout, /umpordez build/);
        }
        const web = path.join(root, 'web');
        const mobile = run(['mobile', '--dry'], {
            command: ['release'], cwd: web
        });
        assert.equal(mobile.status, 1);
        assert.match(mobile.stdout, /no mobile[^]*umpordez add mobile/);
        const flagged = run(['api', '--dry'], {
            command: ['release'], cwd: web
        });
        assert.equal(flagged.status, 1);
        assert.match(flagged.stdout, /release api takes no argument: --dry/);
        const help = run(['site', '--help'], {
            command: ['release'], cwd: root
        });
        assert.equal(help.status, 0);
        assert.match(help.stdout, /scripts\/deploy\/deploy\.sh --only api/);
        const away = run(['api'], { command: ['release'], cwd: root });
        assert.equal(away.status, 1);
        assert.match(away.stdout, /Not inside/);
    });

    it('no longer has the commands that became targets', () => {
        for (const gone of [
            'github-release', 'push-ios', 'push-android', 'push-stores'
        ]) {
            const { status, stdout } = run([], { command: [gone] });
            assert.equal(status, 1, gone);
            assert.match(stdout, new RegExp(`Unknown command: ${gone}`));
        }
    });

    it('the help has every command once, under its heading', () => {
        const { status, stdout } = run([], { command: ['--help'] });
        assert.equal(status, 0);
        const usage = stdout.slice(0, stdout.indexOf('Create flags:'));
        const headings = usage.split('\n').filter(l => /^\w.*:$/.test(l));
        assert.deepEqual(headings, [
            'Project:', 'Release:', 'Mobile, before the release:',
            'Server:', 'Brand:'
        ]);
        const commands = usage.split('\n')
            .filter(l => l.startsWith('  umpordez '))
            .map(l => l.slice('  umpordez '.length).split(/ {2,}/)[0]
                .replace(/ [[<-].*$/, ''));
        assert.deepEqual(commands, [
            'create', 'add', 'set', 'update', 'adopt', 'run',
            'release', 'release mobile', 'release github',
            'release server', 'release api|site|admin|mcp',
            'pre-release', 'archive', 'push', 'store-listing',
            'build', 'push builds', 'builds', 'build-deps', 'brand',
            'icons',
            '<command>', '--version'
        ]);
        for (const command of commands.slice(0, 6)) {
            const help = run(['--help'], { command: [command] });
            assert.match(help.stdout, /^Usage:\n/, command);
        }
        for (const command of ['push', 'build', 'builds', 'build-deps']) {
            const help = run(['--help'], { command: [command] });
            assert.match(help.stdout, /^Usage:\n/, command);
        }
    });

    it('sends nothing to Play on a flag it does not know', () => {
        const { status, stderr } = run(['play-listing', '--chek']);
        assert.equal(status, 1);
        assert.match(stderr, /Nothing was sent/);
    });
});
