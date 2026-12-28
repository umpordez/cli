import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = path.join(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs'
);
const APP_ID = 'com.example.archiver';
const VERSION = '0.1.0';
const BUILD = '1';

const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'umpordez-archive-'))
);
const project = path.join(root, 'project');
const app = path.join(project, 'mobile', 'archiver');
const ios = path.join(app, 'ios');
const bin = path.join(root, 'bin');
const home = path.join(root, 'home');
const temp = path.join(root, 'tmp');
const calls = path.join(root, 'calls.log');
const sentOptions = path.join(root, 'sent.plist');

function write(file, text, mode = 0o644) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, { mode });
}

function fake(name, body) {
    write(
        path.join(bin, name),
        `#!/usr/bin/env bash\necho "${name} $*" >> "$CALLS"\n${body}\n`,
        0o755
    );
}

function plist(values) {
    const rows = Object.entries(values).map(([key, value]) =>
        `<key>${key}</key>\n<string>${value}</string>`);
    return `<plist version="1.0"><dict>\n${rows.join('\n')}\n`
        + '</dict></plist>\n';
}

function appPlist(version, build) {
    return plist({
        CFBundleShortVersionString: version, CFBundleVersion: build
    });
}

function archiveAt(dir, { id = APP_ID, build = BUILD } = {}) {
    write(path.join(dir, 'Info.plist'), '<plist version="1.0"><dict>\n'
        + '<key>ApplicationProperties</key>\n'
        + plist({
            CFBundleIdentifier: id,
            CFBundleShortVersionString: VERSION,
            CFBundleVersion: build
        }).replace('<plist version="1.0">', '').replace('</plist>', '')
        + '</dict></plist>\n');
}

function writeIos({ version = VERSION, build = BUILD } = {}) {
    fs.rmSync(ios, { recursive: true, force: true });
    fs.mkdirSync(path.join(ios, 'Archiver.xcworkspace'),
        { recursive: true });
    write(path.join(ios, 'Podfile'), '');
    write(path.join(ios, 'Archiver', 'Info.plist'),
        appPlist(version, build));
    write(path.join(ios, 'Widget', 'Info.plist'),
        appPlist('$(MARKETING_VERSION)', '$(CURRENT_PROJECT_VERSION)'));
    write(path.join(ios, 'Pods', 'Other', 'Info.plist'),
        appPlist('9.9.9', '99'));
    const code = path.join(ios, 'Archiver.xcodeproj');
    write(path.join(code, 'project.pbxproj'),
        `MARKETING_VERSION = ${version};\n`
        + `CURRENT_PROJECT_VERSION = ${build};\n`);
    const schemes = path.join(code, 'xcshareddata', 'xcschemes');
    for (const name of ['Archiver', 'Widget']) {
        write(path.join(schemes, `${name}.xcscheme`),
            'BuildableName = "Archiver.app"\n');
    }
}

function script(name, args, env) {
    fs.rmSync(calls, { force: true });
    fs.rmSync(sentOptions, { force: true });
    const { status, stdout, stderr } = spawnSync(
        'bash', [path.join(project, 'scripts/release', `${name}.sh`), ...args], {
            cwd: root,
            encoding: 'utf8',
            env: {
                ...process.env,
                PATH: `${bin}${path.delimiter}${process.env.PATH}`,
                HOME: home,
                TMPDIR: temp,
                CALLS: calls,
                SENT_OPTIONS: sentOptions,
                ARCHIVED_BUILD: BUILD,
                ...env
            }
        }
    );
    const log = fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8') : '';
    return { status, stdout, stderr, log };
}

function archive(args = [], env = {}) {
    return script('archive-ios', args, env);
}

const XCODEBUILD = `
if [ "$1" = -version ]; then exit 0; fi
action="$1"
while [ $# -gt 0 ]; do
    case "$1" in
        -archivePath) archive="$2" ;;
        -exportOptionsPlist) options="$2" ;;
    esac
    shift
done
if [ "$action" = archive ]; then
    echo "CompileC a.o a.m (in target 'Archiver' from project 'Archiver')"
    echo "Ld a (in target 'Archiver' from project 'Archiver')"
    tries="$(grep -c '^xcodebuild archive' "$CALLS")"
    if [ -n "$ARCHIVE_ERROR" ] \
        && [ "$tries" -le "\${ARCHIVE_ERROR_TIMES:-9}" ]; then
        echo "noise that stays in the log"
        echo "$ARCHIVE_ERROR"
        echo "** ARCHIVE FAILED **"
        exit 65
    fi
    mkdir -p "$archive"
    sed "s/>BUILD</>$ARCHIVED_BUILD</" "$ARCHIVE_INFO" \\
        > "$archive/Info.plist"
    if [ -n "$APP_PLIST" ]; then
        mkdir -p "$archive/Products/Applications/Archiver.app"
        cp "$APP_PLIST" "$archive/Products/Applications/Archiver.app/Info.plist"
    fi
    echo "** ARCHIVE SUCCEEDED **"
    exit 0
fi
cp "$options" "$SENT_OPTIONS"
if [ -n "$UPLOAD_ERROR" ]; then
    echo "error: exportArchive $UPLOAD_ERROR"
    echo "** EXPORT FAILED **"
    exit 70
fi
echo "** EXPORT SUCCEEDED **"
`;

const PLUTIL = `
if [ -x /usr/bin/plutil ]; then exec /usr/bin/plutil "$@"; fi
key="\${2##*.}"
value="$(grep -A1 "<key>$key</key>" "\${@: -1}" \\
    | sed -nE 's/.*<string>(.*)<.string>.*/\\1/p')"
[ -n "$value" ] && echo "$value"
`;

describe('archive', () => {
    before(() => {
        for (const dir of [bin, home, temp]) {
            fs.mkdirSync(dir);
        }
        execFileSync('node', [
            CLI, 'create', '--preset', 'saas', '--name', 'Archiver',
            '--out', project, '--yes'
        ], { stdio: 'pipe', env: { ...process.env, HOME: home } });
        const config = path.join(app, 'app.json');
        const json = JSON.parse(fs.readFileSync(config, 'utf8'));
        json.expo.ios.bundleIdentifier = APP_ID;
        json.expo.extra.eas.projectId = 'project-id';
        write(config, JSON.stringify(json, null, 4));
        archiveAt(path.join(root, 'template'), { build: 'BUILD' });
        process.env.ARCHIVE_INFO = path.join(root, 'template', 'Info.plist');
        fake('uname', 'echo Darwin');
        fake('xcodebuild', XCODEBUILD);
        fake('plutil', PLUTIL);
        fake('open', '');
        fake('pod', 'echo "pod ran in $PWD"\nexit "${POD_EXIT:-0}"');
        fake('xcrun', 'exit 1');
        fake('eas', 'if [ "$1" = build ]; then echo > build-9.aab; '
            + 'echo "gradle $GRADLE_OPTS" >> "$CALLS"; fi\n'
            + 'if [ "$1" = submit ]; then exit "${EAS_SUBMIT_EXIT:-0}"; fi\n'
            + 'exit "${EAS_EXIT:-0}"');
    });

    function playAnswers(...codes) {
        const file = path.join(root, 'answers.json');
        write(file, JSON.stringify(codes));
        write(path.join(app, 'google-play-key.json'), '{}');
        write(path.join(project, 'scripts/store/play-listing.mjs'),
            `import fs from 'node:fs';
const args = process.argv.slice(2);
if (args[0] === '--on-play') {
    const [code, ...rest] = JSON.parse(fs.readFileSync('${file}'));
    fs.writeFileSync('${file}', JSON.stringify(rest));
    process.exit(code);
}
console.log('notes ' + args);
`);
    }

    after(() => fs.rmSync(root, { recursive: true, force: true }));

    beforeEach(() => writeIos());

    it('archives where the Organizer looks, and opens it', () => {
        const { status, stdout, stderr, log } = archive();
        assert.equal(status, 0, stderr);
        assert.match(log, /^pod install$/m);
        const built = log.match(/^xcodebuild archive .*$/m)?.[0] ?? '';
        assert.ok(built.includes(`-workspace ${ios}/Archiver.xcworkspace `
            + '-scheme Archiver -configuration Release '
            + '-destination generic/platform=iOS'));
        const opened = log.match(/^open (.*)$/m)?.[1] ?? '';
        const archives = path.join(home, 'Library/Developer/Xcode/Archives');
        assert.ok(opened.startsWith(archives));
        assert.match(opened.slice(archives.length),
            /^\/\d{4}-\d\d-\d\d\/Archiver 0\.1\.0 \(1\) [\d.]+\.xcarchive$/);
        assert.doesNotMatch(log, /-exportArchive/);
        assert.equal(stdout.match(/^ {4}Archiver$/gm)?.length, 1);
        assert.match(stdout, /attach build/);
    });

    it('skips the pods with --no-pods', () => {
        const { status, log } = archive(['--no-pods']);
        assert.equal(status, 0);
        assert.doesNotMatch(log, /^pod /m);
    });

    it('uploads, and Xcode keeps its hands off the build number', () => {
        const { status, stdout, log } = archive(['--upload']);
        assert.equal(status, 0);
        assert.match(log, /xcodebuild -exportArchive .*-allowProvisioning/);
        assert.doesNotMatch(log, /^open /m);
        const options = fs.readFileSync(sentOptions, 'utf8');
        for (const [key, value] of [
            ['method', '<string>app-store-connect</string>'],
            ['destination', '<string>upload</string>'],
            ['signingStyle', '<string>automatic</string>'],
            ['manageAppVersionAndBuildNumber', '<false/>'],
            ['uploadSymbols', '<true/>']
        ]) {
            assert.match(options,
                new RegExp(`<key>${key}</key>\\s*${value}`));
        }
        assert.match(stdout, /Uploaded\. Next/);
    });

    it('push ios uploads without being told to', () => {
        const project = path.resolve(ios, '..', '..', '..');
        const script = path.join(project, 'scripts/release/archive-ios.sh');
        const real = fs.readFileSync(script);
        fs.writeFileSync(script, 'echo "got $*"\n');
        const { stdout } = spawnSync(
            'node', [CLI, 'push', 'ios', '--no-pods'],
            { cwd: project, encoding: 'utf8' }
        );
        fs.writeFileSync(script, real);
        assert.equal(stdout, 'got --upload --no-pods\n');
    });

    it('push stops when iOS fails, and says what was sent', () => {
        const project = path.resolve(ios, '..', '..', '..');
        const scripts = ['archive-ios.sh', 'release-android.sh']
            .map(name => path.join(project, 'scripts/release', name));
        const real = scripts.map(file => fs.readFileSync(file));
        fs.writeFileSync(scripts[0], 'echo "ios $*"\nexit 65\n');
        fs.writeFileSync(scripts[1], 'echo "android $*"\n');
        const push = flags => spawnSync(
            'node', [CLI, 'push', ...flags],
            { cwd: project, encoding: 'utf8' }
        );
        const { status, stdout } = push([]);
        fs.writeFileSync(scripts[0], 'echo "ios $*"\n');
        const both = push([]);
        const refused = push(['--path', 'x']);
        scripts.forEach((file, i) => fs.writeFileSync(file, real[i]));
        assert.equal(status, 1);
        assert.match(stdout, /ios --upload\n/);
        assert.doesNotMatch(stdout, /android \n/);
        assert.match(stdout, /push ios: FAILED[^]*push android: not started/);
        assert.match(stdout, /umpordez push ios && umpordez push android/);
        assert.equal(both.status, 0);
        assert.match(both.stdout, /ios --upload\n[^]*android \n/);
        assert.match(both.stdout, /push ios: sent\n.*push android: sent/);
        assert.equal(refused.status, 1);
        assert.doesNotMatch(refused.stdout, /ios --upload|android \n/);
    });

    it('opens or uploads an archive that exists, with no build', () => {
        archiveAt(path.join(root, 'old one.xcarchive'), { build: '7' });
        fs.rmSync(ios, { recursive: true });
        const args = ['--path', 'old one.xcarchive'];
        const opened = archive(args);
        assert.equal(opened.status, 0, opened.stderr);
        assert.ok(opened.log.includes(
            `open ${path.join(root, 'old one.xcarchive')}`
        ));
        const sent = archive([...args, '--upload']);
        assert.equal(sent.status, 0, sent.stderr);
        assert.match(sent.log, /-exportArchive/);
        for (const { log } of [opened, sent]) {
            assert.doesNotMatch(log, /xcodebuild archive|^pod /m);
        }
    });

    it('refuses the archive of another app, or no archive', () => {
        archiveAt(path.join(root, 'other.xcarchive'), { id: 'com.other' });
        const other = archive(['--path', 'other.xcarchive', '--upload']);
        assert.equal(other.status, 1);
        assert.match(other.stderr, /archive is of com\.other/);
        assert.doesNotMatch(other.log, /-exportArchive/);
        assert.equal(archive(['--path', 'nothing.xcarchive']).status, 1);
        assert.equal(archive(['--path', '--upload']).status, 1);
    });

    it('stops before anything on an argument it does not know', () => {
        for (const wrong of ['--uplaod', 'upload']) {
            const { status, stderr, log } = archive(['--upload', wrong]);
            assert.equal(status, 1);
            assert.match(stderr, new RegExp(`Unknown argument: ${wrong}`));
            assert.equal(log, '');
        }
    });

    it('stops outside macOS', () => {
        fake('uname', 'echo Linux');
        const { status, stderr, log } = archive();
        fake('uname', 'echo Darwin');
        assert.equal(status, 1);
        assert.match(stderr, /needs macOS/);
        assert.doesNotMatch(log, /xcodebuild/);
    });

    it('sends to prebuild when there is no workspace', () => {
        fs.rmSync(ios, { recursive: true });
        const { status, stderr } = archive();
        assert.equal(status, 1);
        assert.match(stderr, /prebuild\.sh/);
    });

    it('does not build when ios/ has another version', () => {
        writeIos({ build: '2' });
        const { status, stderr, log } = archive();
        assert.equal(status, 1);
        assert.match(stderr, /CURRENT_PROJECT_VERSION is 2/);
        assert.match(stderr, /ios\/Archiver\/Info\.plist: CFBundleVersion/);
        assert.match(stderr, /bump-version\.sh 0\.1\.0 1/);
        assert.doesNotMatch(log, /^pod |xcodebuild archive/m);
    });

    it('does not build with a Node that Xcode will not find', () => {
        write(path.join(ios, '.xcode.env.local'),
            'export NODE_BINARY=/gone/node\n');
        const { status, stderr, log } = archive();
        assert.equal(status, 1);
        assert.match(stderr, /\/gone\/node/);
        assert.doesNotMatch(log, /xcodebuild archive/);
    });

    it('stops when the pods fail', () => {
        const { status, stderr, log } = archive([], { POD_EXIT: '1' });
        assert.equal(status, 1);
        assert.match(stderr, /pod ran in/);
        assert.doesNotMatch(log, /xcodebuild archive/);
    });

    it('shows the error of a failed archive, and sends nothing', () => {
        const error = '/a/Thing.swift:3:1: error: no such thing';
        const { status, stdout, stderr, log } = archive(
            ['--upload'], { ARCHIVE_ERROR: error }
        );
        assert.equal(status, 1);
        assert.ok(stderr.includes(error));
        assert.doesNotMatch(stdout + stderr, /noise/);
        assert.doesNotMatch(log, /-exportArchive/);
        const file = stderr.match(/^\s*(\/.*archive\.log)$/m)?.[1] ?? '';
        assert.match(fs.readFileSync(file, 'utf8'), /noise/);
    });

    it('archives again, once, when a step that ended well is the error', () => {
        const falseAlarm = 'error: the following command failed with exit '
            + 'code 0 but produced no further output';
        const tries = log => log.match(/^xcodebuild archive/gm).length;
        const passed = archive(
            [], { ARCHIVE_ERROR: falseAlarm, ARCHIVE_ERROR_TIMES: '1' }
        );
        assert.equal(passed.status, 0, passed.stderr);
        assert.equal(tries(passed.log), 2);
        const failed = archive(['--upload'], { ARCHIVE_ERROR: falseAlarm });
        assert.equal(failed.status, 1);
        assert.equal(tries(failed.log), 2);
        assert.doesNotMatch(failed.log, /-exportArchive/);
        const real = archive(
            [], { ARCHIVE_ERROR: `${falseAlarm}\na.swift:1:1: error: no` }
        );
        assert.equal(tries(real.log), 1);
    });

    it('does not send an app that iOS 27 closes as it opens', () => {
        const APP_PLIST = path.join(root, 'app.plist');
        const upload = (sdk, more = {}) => {
            write(APP_PLIST, plist({ DTSDKName: `iphoneos${sdk}`, ...more }));
            return archive(['--upload'], { APP_PLIST });
        };
        const refused = upload('27.3');
        assert.equal(refused.status, 1);
        assert.match(refused.stderr, /closes as soon as it opens on iOS 27/);
        assert.doesNotMatch(refused.log, /-exportArchive/);
        const adopted = upload('27.3', { UIApplicationSceneManifest: 'yes' });
        assert.equal(adopted.status, 0, adopted.stderr);
        assert.equal(upload('26.2').status, 0);
    });

    it('does not send an archive with another build number', () => {
        const { status, stderr, log } = archive(
            ['--upload'], { ARCHIVED_BUILD: '5' }
        );
        assert.equal(status, 1);
        assert.match(stderr, /expected 0\.1\.0 \(build 1\), the archive has/);
        assert.doesNotMatch(log, /-exportArchive/);
    });

    it('says to bump when the build was already uploaded', () => {
        const { status, stderr } = archive(['--upload'], {
            UPLOAD_ERROR: 'The bundle version must be higher than the '
                + 'previously uploaded version: \'1\'.'
        });
        assert.equal(status, 1);
        assert.match(stderr, /bump-version\.sh 0\.1\.0 2/);
        assert.doesNotMatch(stderr, /only the upload again/);
    });

    it('keeps the archive for another try when the upload fails', () => {
        const { status, stderr } = archive(
            ['--upload'], { UPLOAD_ERROR: 'No Accounts' }
        );
        assert.equal(status, 1);
        assert.match(stderr, /Settings → Accounts/);
        assert.match(stderr, /--upload --path ".*\.xcarchive"/);
        assert.doesNotMatch(stderr, /bump-version/);
    });

    it('builds for Android, submits, writes the notes', () => {
        write(path.join(app, 'google-play-key.json'), '{}');
        playAnswers(3);
        const { status, stdout, stderr, log } = script('release-android', []);
        assert.equal(status, 0, stderr);
        assert.match(log, /^eas build .*--profile production --local/m);
        assert.match(log, /^eas submit .*--path build-9\.aab/m);
        assert.match(stdout, /notes --notes,1/);
        assert.ok(!fs.existsSync(path.join(app, 'build-9.aab')));
    });

    it('gives Gradle room, unless told how much', () => {
        const built = GRADLE_OPTS => {
            const { log } = script('build-android', [], { GRADLE_OPTS });
            fs.rmSync(path.join(app, 'build-9.aab'));
            return log.match(/^gradle (.*)$/m)[1];
        };
        assert.match(built(''), /MaxMetaspaceSize=1g.*idletimeout=60000/);
        const mine = built('-Dorg.gradle.jvmargs=-Xmx6g');
        assert.match(mine, /jvmargs=-Xmx6g/);
        assert.doesNotMatch(mine, /MaxMetaspaceSize/);
    });

    it('builds nothing when Google Play has the build already', () => {
        playAnswers(0);
        const { status, stderr, log } = script('release-android', []);
        assert.equal(status, 1);
        assert.match(stderr, /already has versionCode 1/);
        assert.doesNotMatch(log, /^eas build/m);
    });

    it('asks Google Play when the submit ends in an error', () => {
        const env = { EAS_SUBMIT_EXIT: '1' };
        playAnswers(3, 0);
        const arrived = script('release-android', [], env);
        assert.equal(arrived.status, 0, arrived.stderr);
        assert.match(arrived.stdout, /arrived all the same/);
        assert.match(arrived.stdout, /notes --notes,1/);
        playAnswers(3, 3);
        const lost = script('release-android', [], env);
        assert.equal(lost.status, 1);
        assert.match(lost.stderr, /submit failed\. Keeping/);
        assert.ok(fs.existsSync(path.join(app, 'build-9.aab')));
        fs.rmSync(path.join(app, 'build-9.aab'));
    });

    it('starts no Android build on wrong arguments', () => {
        for (const [name, ...args] of [
            ['release-android', '--trakc'], ['release-android', '--path', ''],
            ['release-android', '--path', '--help'],
            ['build-android', '--install'], ['build-android', 'apk']
        ]) {
            const { status, log } = script(name, args);
            assert.equal(status, 1, `${name} ${args}`);
            assert.equal(log, '');
        }
    });
});
