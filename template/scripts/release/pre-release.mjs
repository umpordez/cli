#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isatty } from 'node:tty';
import {
    APP, APP_PATH, REPO, STORE_CONFIG, easEnv, playLocales, readJson
} from '../store/lib.mjs';
import {
    hasContent, readChangelog, sectionHeading, writeChangelog
} from './changelog.mjs';
import { writeWithClaude } from './claude-notes.mjs';
import {
    acceptNotes, blankNotes, notesOfHalfwayRun, playNote, readNotes,
    showNotes, stopWithDraft, trimmed, writeNotes
} from './notes.mjs';
import {
    Stop, confirm, git, isInstalled, list, runShowing
} from './terminal.mjs';

const HELP = `pre-release: cuts a version and leaves it ready for its binaries.

  umpordez pre-release [patch|minor|major]

  With none of them it looks at the App Store. When the version of
  app.json is newer than the one people have, it was cut and never got
  out: it goes on with it, like --current. If not, it is a patch.

  --current       keep the version and build of app.json: one that was
                  cut and never sent. [Unreleased] joins its section.
                  Also how to go on after a run that stopped halfway
  --notes <file>  the release notes, as JSON:
                  { "title"?, "apple": { "<locale>": "..." },
                    "play": { "<locale>": "..." } }
  --dry           show the version, the notes and the steps: changes no
                  file of the project, sends nothing to a store
  --no-push       everything here, nothing sent to the stores
  --quick         the preflight without typecheck, lint and tests
  --yes           no questions: also commits and sends to the stores
  --help

In order, and it stops at the first step that fails:

  1. checks: [Unreleased] has content, the git tree is clean, the store
     listings pass, the native packages match the Expo SDK, eas is
     installed and logged in
  2. release notes in every locale of store.config.json and of
     fastlane/metadata/android/, written by the \`claude\` command from
     CHANGELOG.md. You accept, edit or stop. Without claude it leaves a
     draft to fill in and hand back with --notes
  3. bump-version.sh, the section in CHANGELOG.md, releaseNotes in
     store.config.json, changelogs/<versionCode>.txt
  4. pod install, when ${APP_PATH}/ios has a Podfile
  5. release-preflight.sh
  6. a commit, "release <version>", with only the files above. Never a
     git push
  7. \`eas metadata:push\`: creates the version in App Store Connect, or
     updates the one that is open there, with the whole
     store.config.json. Then store-creatives.mjs: the header and
     search images, when there are any
  8. play-listing.mjs --start: opens the version on the testing track of
     Google Play as a draft, with its notes. Only you see it
  9. store-listing.mjs --android: the texts and images of the Play page.
     Play keeps no page per version: this one goes public when Google
     approves it, even before the build. With Managed publishing on in
     the Play Console it waits there until you publish

What is left is the binary of each store (umpordez push) and
sending for review (umpordez release mobile).`;

const KINDS = ['patch', 'minor', 'major'];
const SWITCHES = ['--current', '--dry', '--no-push', '--quick', '--yes'];
const EAS_MAJOR = 28;

const SCRIPTS = join(REPO, 'scripts');
const CONFIG_PATH = `${APP_PATH}/store.config.json`;
const PLAY_PATH = `${APP_PATH}/fastlane/metadata/android`;
const PUSH_COMMAND = 'umpordez store-listing --ios';

const done = {
    wrote: false, committed: false, push: 'not sent', play: false
};

function parseArgs(args) {
    const options = { kind: null, notes: null, flags: new Set() };
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (SWITCHES.includes(arg)) {
            options.flags.add(arg);
        } else if (arg === '--notes') {
            i += 1;
            if (!args[i] || args[i].startsWith('--')) {
                throw new Stop('--notes needs a file.');
            }
            options.notes = resolve(args[i]);
        } else if (KINDS.includes(arg) && !options.kind) {
            options.kind = arg;
        } else {
            throw new Stop(`Unknown argument: ${arg}\n`
                + 'Try: umpordez pre-release --help');
        }
    }
    if (options.kind && options.flags.has('--current')) {
        throw new Stop(`--current keeps the version: take ${options.kind} `
            + 'out, or --current.');
    }
    return options;
}

function changedFiles() {
    const prefix = git('rev-parse', '--show-prefix').trim();
    return git('status', '--porcelain', '-z', '-uall', '--no-renames',
        '--', '.')
        .split('\0')
        .filter(Boolean)
        .map(entry => entry.slice(3 + prefix.length));
}

function isReleaseFile(file) {
    if (file === 'CHANGELOG.md') {
        return true;
    }
    if (!file.startsWith(`${APP_PATH}/`)) {
        return false;
    }
    const inApp = file.slice(APP_PATH.length + 1);
    return ['package.json', 'package-lock.json', 'app.json',
        'store.config.json', 'android/app/build.gradle',
        'ios/Podfile.lock'].includes(inApp)
        || /^ios\/.*(Info\.plist|project\.pbxproj)$/.test(inApp)
        || /^ios\/[^/]+\.xcworkspace\//.test(inApp)
        || /^fastlane\/metadata\/android\/[^/]+\/changelogs\/\d+\.txt$/
            .test(inApp);
}

function numbers(version) {
    return version.split('.').map(Number);
}

function isNewer(version, other) {
    const [a, b] = [numbers(version), numbers(other)];
    const i = a.findIndex((part, at) => part !== (b[at] ?? 0));
    return i !== -1 && a[i] > (b[i] ?? 0);
}

function versionOnAppStore() {
    const file = join(APP, 'eas.json');
    const id = existsSync(file)
        ? readJson(file).submit?.production?.ios?.ascAppId
        : null;
    if (!/^\d+$/.test(id ?? '') || !isInstalled('curl')) {
        return null;
    }
    const { status, stdout } = spawnSync('curl', [
        '-fsS', '--max-time', '10',
        `https://itunes.apple.com/lookup?id=${id}&t=${Date.now()}`
    ], { encoding: 'utf8' });
    try {
        const version = JSON.parse(status === 0 ? stdout : '{}')
            .results?.[0]?.version;
        return /^\d+(\.\d+)*$/.test(version ?? '') ? version : null;
    } catch {
        return null;
    }
}

function keepVersionNeverOut(options) {
    if (options.kind || options.flags.has('--current')) {
        return;
    }
    const { version } = readJson(join(APP, 'app.json')).expo;
    const live = versionOnAppStore();
    if (live && isNewer(version, live)) {
        console.log(`The App Store has ${live}. ${version} was cut and never `
            + 'got there, so this goes on with it.\nFor a new number: '
            + 'umpordez pre-release patch\n');
        options.flags.add('--current');
    }
}

function targetVersion(options) {
    const { expo } = readJson(join(APP, 'app.json'));
    const now = {
        version: expo.version,
        code: Number(expo.android?.versionCode),
        build: String(expo.ios?.buildNumber ?? '')
    };
    const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(now.version ?? '');
    if (!parts || !Number.isInteger(now.code) || !now.build) {
        throw new Stop(`${APP_PATH}/app.json needs a version like 1.2.3, `
            + 'android.versionCode and ios.buildNumber.');
    }
    if (options.flags.has('--current')) {
        return { now, target: now };
    }
    const [major, minor, patch] = parts.slice(1).map(Number);
    const version = {
        major: `${major + 1}.0.0`,
        minor: `${major}.${minor + 1}.0`,
        patch: `${major}.${minor}.${patch + 1}`
    }[options.kind ?? 'patch'];
    const code = now.code + 1;
    return { now, target: { version, code, build: String(code) } };
}

function storeLocales() {
    if (!existsSync(STORE_CONFIG)) {
        throw new Stop(`${CONFIG_PATH} is missing: umpordez add store`);
    }
    const apple = Object.keys(readJson(STORE_CONFIG).apple?.info ?? {});
    const play = playLocales();
    if (!apple.length || !play.length) {
        throw new Stop(`No locale in ${apple.length
            ? `${PLAY_PATH}/` : `apple.info of ${CONFIG_PATH}`}`);
    }
    for (const script of [
        'app/bump-version.sh', 'release/release-preflight.sh'
    ]) {
        if (!existsSync(join(SCRIPTS, script))) {
            throw new Stop(`scripts/${script} is missing.`);
        }
    }
    return { apple, play };
}

function checkChangelog(changelog, now, options) {
    if (hasContent(changelog.unreleased.body)) {
        return;
    }
    if (!options.flags.has('--current')) {
        throw new Stop('[Unreleased] of CHANGELOG.md is empty: nothing to '
            + `release. If ${now.version} was cut and never sent, go on `
            + 'with it: umpordez pre-release --current');
    }
    if (!hasContent(changelog.section?.body ?? '')) {
        throw new Stop('CHANGELOG.md has nothing under [Unreleased] nor '
            + `under [${now.version}].`);
    }
}

function treeProblem(options) {
    const isCurrent = options.flags.has('--current');
    const files = changedFiles()
        .filter(file => !isCurrent || !isReleaseFile(file));
    if (!files.length) {
        return null;
    }
    return `The git tree is not clean:\n${list(files)}\n`
        + 'Commit or stash them first.' + (isCurrent ? '' : ' A run that '
        + 'stopped halfway goes on with: umpordez pre-release --current');
}

function easProblem() {
    console.log('Checking eas and its login');
    if (!isInstalled('eas')) {
        return 'eas is not installed: npm install -g eas-cli '
            + '(or --no-push)';
    }
    const ran = (...args) => spawnSync(
        'eas', args, { cwd: APP, encoding: 'utf8', stdio: 'pipe', input: '' }
    );
    const major = /^eas-cli\/(\d+)\./.exec(ran('--version').stdout)?.[1];
    if (Number(major ?? 0) < EAS_MAJOR) {
        return `eas-cli ${major ?? 'with no version'} is too old: `
            + 'npm install -g eas-cli (or --no-push)';
    }
    return ran('whoami').status === 0
        ? null
        : 'eas is not logged in: eas login (or --no-push)';
}

function findNotes(plan, options) {
    const { changelog, target, locales } = plan;
    if (options.notes) {
        return readNotes(options.notes, locales);
    }
    const saved = notesOfHalfwayRun(changelog, target, locales, options);
    if (saved) {
        return saved;
    }
    const wantsTitle = changelog.namesBuilds
        && !changelog.hasDateAndBuilds && !changelog.section;
    if (isInstalled('claude')) {
        return writeWithClaude({
            body: changelog.body,
            locales,
            version: target.version,
            wantsTitle,
            isSameVersion: options.flags.has('--current')
                && existsSync(playNote(locales.play[0], target.code))
        }, options);
    }
    const why = 'The claude command is not here to write the notes.';
    if (options.flags.has('--dry')) {
        console.log(`\n${why} A real run would leave a draft to fill in.`);
        return null;
    }
    throw stopWithDraft(why, blankNotes(locales, wantsTitle), options);
}

function writeVersion({ target }, notes, options) {
    done.wrote = true;
    if (!options.flags.has('--current')) {
        console.log(`\n==> Version ${target.version}`);
        const isBumped = runShowing('bash', [
            join(SCRIPTS, 'app/bump-version.sh'), target.version, target.build
        ]);
        if (!isBumped) {
            throw new Stop('bump-version.sh failed.', 'The tree was clean, '
                + 'so git restore on the files above undoes it. Then run '
                + 'this again.');
        }
    }
    writeChangelog(readChangelog(target.version), target, notes.title);
    writeNotes(notes, target.code);
    console.log(`\nCHANGELOG.md and the notes of ${target.version} are `
        + 'written.');
}

function installPods() {
    const ios = join(APP, 'ios');
    if (!existsSync(join(ios, 'Podfile'))) {
        return;
    }
    if (!isInstalled('pod')) {
        console.log('\nNo CocoaPods on this machine: pod install is left '
            + 'for the one that archives.');
        return;
    }
    console.log('\n==> pod install\n    it can take some minutes');
    const log = join(mkdtempSync(join(tmpdir(), 'pre-release-')), 'pods.log');
    const { status, stdout, stderr, error } = spawnSync('pod', ['install'], {
        cwd: ios, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024
    });
    const output = `${stdout ?? ''}${stderr ?? ''}${error?.message ?? ''}`;
    writeFileSync(log, output);
    if (status !== 0) {
        console.error(output.trimEnd().split('\n').slice(-20).join('\n'));
        throw new Stop(`pod install failed. Full log: ${log}`);
    }
    console.log(`    done, log: ${log}`);
}

function preflight(options) {
    const isReady = runShowing('bash', [
        join(SCRIPTS, 'release/release-preflight.sh'),
        ...(options.flags.has('--quick') ? ['--quick'] : [])
    ]);
    if (!isReady) {
        throw new Stop('The preflight failed.');
    }
}

function checkEarly(options) {
    const checks = [['store listings', process.execPath,
        [join(SCRIPTS, 'store/check-store.mjs')]]];
    const expoBin = join(APP, 'node_modules', '.bin', 'expo');
    if (!options.flags.has('--quick') && existsSync(expoBin)) {
        checks.push(['expo install --check', expoBin,
            ['install', '--check']]);
    }
    const failed = checks.flatMap(([name, command, args]) => {
        const { status, stdout, stderr } = spawnSync(command, args, {
            cwd: APP, encoding: 'utf8', input: '',
            env: { ...process.env, CI: '1' }
        });
        const lines = `${name === 'store listings' ? '' : stdout}${stderr}`
            .trim().split('\n').slice(-15);
        return status === 0 ? [] : [`${name}:\n${list(lines)}`];
    });
    return failed.length
        ? `Not ready for a release:\n${failed.join('\n')}`
        : null;
}

function commit({ target }, options) {
    const changed = changedFiles();
    const files = changed.filter(isReleaseFile);
    const others = changed.filter(file => !isReleaseFile(file));
    if (others.length) {
        console.log(`\nNot part of the release, left as they are:\n`
            + list(others));
    }
    if (!files.length) {
        console.log('\nNothing to commit.');
        done.committed = true;
        return;
    }
    console.log(`\nTo commit:\n${list(files)}`);
    if (!confirm(`Commit as "release ${target.version}"?`, options)) {
        console.log('Not committed.');
        return;
    }
    git('add', '--', ...files);
    git('commit', '-m', `release ${target.version}`, '-m',
        `Android versionCode ${target.code}, iOS build ${target.build}. The `
        + 'changelog\nsection and the release notes of both stores, in '
        + 'every language.', '--', ...files);
    done.committed = true;
    console.log(`Committed as "release ${target.version}". Not pushed: `
        + 'git push is yours.');
}

function pushToApple({ target }, options) {
    if (options.flags.has('--no-push')) {
        return;
    }
    console.log('\n==> App Store Connect\nThis sends the whole '
        + 'store.config.json: texts, screenshots, review details\nand the '
        + `notes. It creates ${target.version} there. A version that is `
        + 'still open there\n(not released yet) is not kept next to it: '
        + `it becomes ${target.version}.\nNothing is sent for review.`);
    if (!confirm('Send it to App Store Connect?', options)) {
        return;
    }
    done.push = 'failed';
    const flags = isatty(0) ? [] : ['--non-interactive'];
    if (!runShowing('eas', ['metadata:push', ...flags], APP, easEnv())) {
        throw new Stop('eas metadata:push failed.');
    }
    done.push = 'sent';
    if (!runShowing(process.execPath, [
        join(SCRIPTS, 'store/store-creatives.mjs'), '--yes'
    ])) {
        console.error('\nThe header and search images did not go. Once it '
            + 'is fixed:\n  node scripts/store/store-creatives.mjs');
    }
}

function startOnPlay({ target }, options) {
    if (options.flags.has('--no-push')) {
        return;
    }
    const { serviceAccountKeyPath = './google-play-key.json' } =
        readJson(join(APP, 'eas.json')).submit?.production?.android ?? {};
    console.log('\n==> Google Play');
    if (!existsSync(resolve(APP, serviceAccountKeyPath))) {
        console.log(`No key at ${APP_PATH}/${serviceAccountKeyPath}: the `
            + 'version starts there with the build.');
        return;
    }
    console.log(`This opens ${target.version} as a draft on the testing `
        + 'track, with its notes. Nobody\nsees it until the build is there. '
        + 'The store page does not change.');
    if (!confirm('Start it on Google Play?', options)) {
        return;
    }
    done.play = runShowing(process.execPath, [
        join(SCRIPTS, 'store/play-listing.mjs'), '--start', `${target.code}`
    ]);
    if (done.play) {
        sendPlayPage(options);
    }
}

function sendPlayPage(options) {
    console.log('\n==> The page on Google Play\nTexts and images, in every '
        + 'language. An image that did not change stays as it is.\nPlay '
        + 'keeps no page per version: this one goes public when Google '
        + 'approves it,\neven before the build. To have it wait for you, '
        + 'turn on Play Console →\nPublishing overview → Managed '
        + 'publishing first.');
    if (confirm('Send the page to Google Play?', options)) {
        done.playPage = runShowing(process.execPath, [
            join(SCRIPTS, 'store/store-listing.mjs'), '--android', '--yes'
        ]);
    }
}

function showWhatIsLeft({ target }) {
    const steps = [
        ...(done.committed ? [] : ['Commit the files of the release.']),
        ...(done.push === 'sent' ? [] : [
            `${PUSH_COMMAND}\n     (creates ${target.version} in App Store `
            + 'Connect, with its notes)'
        ]),
        ...(done.play ? [] : [
            `node scripts/store/play-listing.mjs --start ${target.code}\n     `
            + '(a draft on Google Play, with its notes)'
        ]),
        'umpordez push ios\n     (the iOS build, to App Store Connect)',
        'umpordez push android\n     (the .aab and its notes, to the '
        + 'internal track of Play)',
        'umpordez release mobile\n     (checks both stores, sends for review '
        + 'and tags the version)',
        ...(done.playPage ? [] : [
            'umpordez store-listing --android\n     (the texts and images '
            + 'of the Play page)'
        ])
    ];
    const apple = done.push === 'sent'
        ? 'App Store Connect has its texts and notes.'
        : 'NOTHING WAS SENT to App Store Connect.';
    const play = done.play
        ? `Google Play has it as a draft, with its notes${done.playPage
            ? ', and the page was sent.' : '. The page was not sent.'}`
        : 'NOTHING WAS SENT to Google Play.';
    console.log(`\n${target.version} (Android versionCode ${target.code}, `
        + `iOS build ${target.build}) is ready here.\n${apple}\n${play}\n`
        + 'Left:\n');
    steps.forEach((step, i) => console.log(`  ${i + 1}. ${step}`));
}

function showDry({ target, changelog }, notes, options) {
    const heading = changelog.section
        ? changelog.lines[changelog.section.start]
        : sectionHeading(changelog, target, notes?.title);
    const steps = [
        options.flags.has('--current')
            ? 'keep the version'
            : `bump-version.sh ${target.version} ${target.build}`,
        `CHANGELOG.md: ${heading}`,
        `${CONFIG_PATH}: releaseNotes`,
        `${PLAY_PATH}/<locale>/changelogs/${target.code}.txt`,
        ...(existsSync(join(APP, 'ios', 'Podfile')) ? ['pod install'] : []),
        `release-preflight.sh${options.flags.has('--quick')
            ? ' --quick' : ''}`,
        `commit "release ${target.version}"`,
        ...(options.flags.has('--no-push') ? [] : [
            'eas metadata:push',
            `play-listing.mjs --start ${target.code}`,
            'store-listing.mjs --android'
        ])
    ];
    console.log(`\nA real run would do:\n${list(steps)}\n`
        + '\nNothing was written in the project and nothing was sent.');
}

function reportStop(err, options) {
    console.error('');
    console.error(err instanceof Stop ? err.message : err);
    if (!done.wrote) {
        console.error('\nNothing was written in the project and nothing was '
            + 'sent.');
        return;
    }
    const left = changedFiles().filter(isReleaseFile);
    if (left.length) {
        console.error(`\nWritten, not committed:\n${list(left)}`);
    }
    if (done.committed) {
        console.error('\nThe release is committed, not pushed to git.');
    }
    if (done.push === 'failed') {
        console.error('\nApp Store Connect may have part of it: eas says '
            + `above what failed.\nSending again is safe: ${PUSH_COMMAND}`);
        return;
    }
    console.error('\nNothing was sent to App Store Connect.');
    const flags = [...options.flags].filter(flag => flag !== '--current');
    console.error(err.next ?? 'Fix it. Commit a fix in any other file, and '
        + 'go on with the same\nversion and build:\n  '
        + ['umpordez pre-release --current', ...flags].join(' '));
}

function makePlan(options) {
    const locales = storeLocales();
    const { now, target } = targetVersion(options);
    const changelog = readChangelog(target.version);
    checkChangelog(changelog, now, options);
    if (changelog.section && !options.flags.has('--current')) {
        throw new Stop(`CHANGELOG.md already has [${target.version}].`);
    }
    return { now, target, changelog, locales };
}

function problemsNow(options) {
    const dirty = treeProblem(options);
    if (dirty && !options.flags.has('--dry')) {
        return [dirty];
    }
    console.log('Checking the store listings and the native packages');
    return [dirty, checkEarly(options)].filter(Boolean);
}

function showStart({ now, target, changelog, locales }, isAccepted, options) {
    const name = v => `${v.version} (versionCode ${v.code}, build ${v.build})`;
    console.log(options.flags.has('--current')
        ? `Version ${name(target)}, kept`
        : `Version ${name(now)} to ${name(target)}`);
    console.log(isAccepted
        ? `\nIts notes are already written, in ${locales.apple.length} `
            + `locales of the App Store and ${locales.play.length} of `
            + 'Google Play.\nTo change them: --notes <file>'
        : `\nWhat changed:\n\n${changelog.body}`);
}

function hasNotesOfBefore({ changelog, target, locales }, options) {
    return !options.notes && Boolean(
        notesOfHalfwayRun(changelog, target, locales, options)
    );
}

function rehearse(plan, problems, options) {
    showStart(plan, hasNotesOfBefore(plan, options), options);
    for (const problem of problems) {
        console.log(`\nA real run would stop here. ${problem}`);
    }
    const found = findNotes(plan, options);
    if (found) {
        showNotes(trimmed(found, plan.locales));
    }
    showDry(plan, found, options);
}

function preRelease(options) {
    keepVersionNeverOut(options);
    const plan = makePlan(options);
    const problems = problemsNow(options);
    if (options.flags.has('--dry')) {
        rehearse(plan, problems, options);
        return;
    }
    const problem = problems[0]
        ?? (options.flags.has('--no-push') ? null : easProblem());
    if (problem) {
        throw new Stop(problem);
    }
    const isAccepted = hasNotesOfBefore(plan, options);
    showStart(plan, isAccepted, options);
    const found = findNotes(plan, options);
    const notes = isAccepted
        ? trimmed(found, plan.locales)
        : acceptNotes(found, plan.locales, options);
    writeVersion(plan, notes, options);
    installPods();
    preflight(options);
    commit(plan, options);
    pushToApple(plan, options);
    startOnPlay(plan, options);
    showWhatIsLeft(plan);
}

function main(args) {
    if (args.includes('--help') || args.includes('-h')) {
        console.log(HELP);
        return;
    }
    let options = { flags: new Set() };
    try {
        options = parseArgs(args);
        preRelease(options);
    } catch (err) {
        reportStop(err, options);
        process.exitCode = 1;
    }
}

main(process.argv.slice(2));
