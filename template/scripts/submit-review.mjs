#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { appleApi, appleAppId } from './store/apple.mjs';
import {
    APP, APP_PATH, PLAY_LISTING, REPO, STORE_CONFIG, elapsed, isStarter,
    playLocales, readJson
} from './store/lib.mjs';

const HELP = `release: sends the version of app.json for review, in both
stores, and tags the repository. It comes after pre-release and
push-stores, and builds nothing.

  umpordez release                both stores, asks first
  umpordez release --ios          only the App Store
  umpordez release --android      only Google Play
  umpordez release --dry          checks everything, changes nothing
  umpordez release --rollout 10   on Google Play, for 10% of the people.
                                  Later, --android --rollout 100
  umpordez release --at <commit>  the commit the builds were made from,
                                  when it is not the one of pre-release
  umpordez release --no-github    no release on GitHub: the tag stays here
  umpordez release --yes          does not ask

It checks all of this first, and with one problem nothing is sent:

- git: everything is committed, and "release <version>" is the last
  commit of the app. The tag goes on it, never on what came later;
- the release notes are here, in every language of both stores;
- App Store: the version is open there and has every language, and its
  build arrived. A build Apple is still processing is waited for;
- Google Play: it has the versionCode, and production has none newer.

Then it puts right what differs and sends:

- App Store: the notes that are not the ones here, the build attached to
  the version, and the version sent for review. When it goes live is
  what the version says there (by hand, or once approved);
- Google Play: the versionCode on the production track, with the notes
  that are here, sent for review. Once approved it goes live, unless
  Managed publishing is on in the Play Console;
- git: the tag v<version>, or <app>-v<version> in a project with more
  than one app;
- GitHub: the tag is pushed and the release created, with the section
  of the version in CHANGELOG.md as its notes. It needs gh, logged in,
  and the commit of the tag already on the remote: no branch is pushed
  for you. Without one of them the plan says which, the stores go on
  and umpordez github-release does it later. With --no-github nothing
  leaves this machine: git push origin <tag> is yours.

A second run skips what was already sent, the release on GitHub too.

It talks to the App Store with the Apple login of eas, the same one of
\`eas metadata:push\`: nothing to set up. With an App Store Connect API
key there is no login, for a CI or for who prefers it. The first of
these that has one is used:

  ${APP_PATH}/eas.json, submit.production.ios: ascApiKeyPath,
    ascApiKeyId and ascApiKeyIssuerId
  the .env of ${APP_PATH}/, of server/ or of the root:
    EXPO_ASC_API_KEY_PATH, EXPO_ASC_KEY_ID and EXPO_ASC_ISSUER_ID
  the same three in the environment

Google Play uses the key of the other commands, google-play-key.json.`;

const VALUED = ['--rollout', '--at'];
const FLAGS = [
    '--ios', '--android', '--dry', '--yes', '--no-github', ...VALUED
];
const PLAY = { ready: 0, inProduction: 4, notForReview: 5 };
const OPEN_STATES = [
    'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'DEVELOPER_REJECTED',
    'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'
];
const SENT_STATES = [
    'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'PENDING_APPLE_RELEASE',
    'PENDING_DEVELOPER_RELEASE', 'PROCESSING_FOR_DISTRIBUTION',
    'READY_FOR_DISTRIBUTION'
];
const WAS_LIVE = ['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION'];
const BUILD_POLL = 30 * 1000;
const BUILD_POLLS = 120;

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
const value = flag => has(flag) ? args[args.indexOf(flag) + 1] : undefined;

const { expo } = readJson(join(APP, 'app.json'));
const VERSION = expo.version;
const BUILD = String(expo.ios?.buildNumber ?? '');
const CODE = String(expo.android?.versionCode ?? '');
const APP_NAME = process.env.UMPORDEZ_APP_NAME;
const TAG = `${APP_NAME ? `${APP_NAME}-` : ''}v${VERSION}`;
const GITHUB = join(import.meta.dirname, 'github-release.mjs');
const LATER = `umpordez github-release ${VERSION}${APP_NAME
    ? ` --app ${APP_NAME}` : ''}`;

function checkArgs() {
    const strange = args.find((arg, i) =>
        !FLAGS.includes(arg) && !VALUED.includes(args[i - 1]));
    if (strange) {
        throw new Error(`Unknown argument: ${strange}\n`
            + 'Try: umpordez release --help');
    }
    const rollout = Number(value('--rollout') ?? 100);
    if (!(rollout > 0 && rollout <= 100)) {
        throw new Error('--rollout takes a number from 1 to 100.');
    }
    if (has('--rollout') && has('--ios') && !has('--android')) {
        throw new Error('--rollout is only for Google Play.');
    }
    if (has('--at') && (value('--at') ?? '--').startsWith('--')) {
        throw new Error('--at needs a commit.');
    }
}

function git(...rest) {
    const { status, stdout, stderr, error } = spawnSync(
        'git', rest, { cwd: REPO, encoding: 'utf8' }
    );
    return {
        isOk: status === 0,
        out: (stdout ?? '').trim(),
        why: (error?.message ?? stderr ?? '').trim()
    };
}

function commitOf(name) {
    const { isOk, out } = git(
        'rev-parse', '--verify', '--quiet', `${name}^{commit}`
    );
    return isOk ? out : null;
}

function releaseCommit() {
    return git('log', '--format=%H %s', '--', APP_PATH).out.split('\n')
        .find(line => line.slice(line.indexOf(' ') + 1)
            === `release ${VERSION}`)?.split(' ')[0] ?? null;
}

function indented(text) {
    return text.split('\n').map(line => `  ${line}`).join('\n');
}

function numbersAt(commit) {
    const { isOk, out } = git('show', `${commit}:./${APP_PATH}/app.json`);
    if (!isOk) {
        return 'no app.json';
    }
    const then = JSON.parse(out).expo;
    return nameOf(then.version, then.android?.versionCode,
        then.ios?.buildNumber);
}

function nameOf(version, code, build) {
    return `${version} (Android versionCode ${code}, iOS build ${build})`;
}

function checkRepository() {
    const status = git('status', '--porcelain', '--', '.');
    if (!status.isOk) {
        return { problems: [`git: ${status.why}`] };
    }
    const problems = status.out
        ? [`Not everything is committed:\n${indented(status.out)}`] : [];
    const tagged = commitOf(`refs/tags/${TAG}`);
    const asked = has('--at') ? commitOf(value('--at')) : null;
    if (has('--at') && !asked) {
        problems.push(`No commit ${value('--at')} here.`);
        return { problems };
    }
    if (tagged && asked && tagged !== asked) {
        problems.push(`The tag ${TAG} is already on ${tagged.slice(0, 9)}, `
            + `not on ${value('--at')}.`);
    }
    const commit = asked ?? tagged ?? releaseCommit();
    if (!commit) {
        problems.push(`No commit "release ${VERSION}" of ${APP_PATH}: was `
            + 'pre-release run? If the builds came from another commit, '
            + 'say which: --at <commit>');
        return { problems };
    }
    const now = nameOf(VERSION, CODE, BUILD);
    const then = numbersAt(commit);
    if (then !== now) {
        problems.push(`app.json is ${now}, and in ${commit.slice(0, 9)} it `
            + `is ${then}.`);
    }
    const later = asked || tagged ? '' : git(
        'log', '--oneline', `${commit}..HEAD`, '--', APP_PATH
    ).out;
    if (later) {
        problems.push(`The app changed after "release ${VERSION}":\n`
            + `${indented(later)}\nWhich commit did the builds come from? `
            + `Without these: --at ${commit.slice(0, 9)}\n`
            + 'With all of them: --at HEAD');
    }
    return { problems, commit, isTagged: Boolean(tagged) };
}

function githubRelease(stdio, ...rest) {
    return spawnSync(process.execPath, [GITHUB, VERSION, ...rest], {
        cwd: REPO, encoding: 'utf8', stdio
    });
}

function firstProblem(text) {
    const [first = ''] = text.trim().split(/\n{2,}/)
        .filter(part => part.trim() !== 'Not ready:');
    return first.split('\n')[0].replace(/\.$/, '');
}

function checkGithub({ commit, isTagged }) {
    if (has('--no-github')) {
        return { isOff: true };
    }
    if (!existsSync(GITHUB)) {
        return {
            why: 'scripts/github-release.mjs is not here: umpordez update '
                + 'brings it, or umpordez adopt'
        };
    }
    const { status, stdout, stderr, error } = githubRelease(
        'pipe', ...(isTagged ? [] : ['--at', commit]), '--dry'
    );
    if (status !== 0) {
        return {
            why: firstProblem(error?.message ?? stderr ?? '')
                || 'umpordez github-release --dry tells why'
        };
    }
    const isThere = (stdout ?? '').split('\n')
        .includes(`${TAG}: already there`);
    return isThere ? { isThere } : { isReady: true };
}

function githubPlan({ isOff, isThere, isReady, why }) {
    if (isOff) {
        return 'nothing, --no-github. The tag stays here';
    }
    if (isThere) {
        return `the release ${TAG} is there`;
    }
    return isReady
        ? `the tag is pushed and the release ${TAG} created, with the `
            + 'notes of the changelog'
        : `no release, ${why}\n    Later: ${LATER}`;
}

function publishOnGithub({ isThere, isReady, why }) {
    if (isThere) {
        return `the release ${TAG} was already there`;
    }
    if (!isReady) {
        return `no release, ${why}\n  Later: ${LATER}`;
    }
    console.log('\n==> GitHub');
    return githubRelease('inherit', '--yes').status === 0
        ? `the release ${TAG} is published`
        : `NOT published, the reason is above. Later: ${LATER}`;
}

function clean(text) {
    return (text ?? '').replaceAll('\r\n', '\n').trim();
}

function isWritten(text) {
    return Boolean(clean(text)) && !isStarter(text);
}

function appleNotes() {
    const { info = {} } = readJson(STORE_CONFIG).apple ?? {};
    return Object.fromEntries(Object.entries(info)
        .map(([locale, { releaseNotes }]) => [locale, clean(releaseNotes)]));
}

function checkNotes(stores) {
    const missing = [];
    if (stores.ios) {
        const { version } = readJson(STORE_CONFIG).apple ?? {};
        if (version !== VERSION) {
            missing.push(`store.config.json is of version ${version}`);
        }
        missing.push(...Object.entries(appleNotes())
            .filter(([, text]) => !isWritten(text))
            .map(([locale]) => `App Store ${locale}`));
    }
    if (stores.android) {
        const locales = playLocales();
        missing.push(...(locales.length ? locales : ['any language'])
            .filter(locale => {
                const file = join(
                    PLAY_LISTING, locale, 'changelogs', `${CODE}.txt`
                );
                return !existsSync(file)
                    || !isWritten(readFileSync(file, 'utf8'));
            })
            .map(locale => `Google Play ${locale}, changelogs/${CODE}.txt`));
    }
    return missing.length
        ? [`The release notes of ${VERSION} are not all here:\n`
            + `${indented(missing.join('\n'))}\n`
            + 'umpordez pre-release --current writes them.']
        : [];
}

async function findBuild(call, appId) {
    const query = new URLSearchParams({
        'filter[app]': appId,
        'filter[version]': BUILD,
        'filter[preReleaseVersion.version]': VERSION,
        'filter[preReleaseVersion.platform]': 'IOS'
    });
    const { data = [] } = await call('GET', `/builds?${query}`);
    return data[0] ?? null;
}

function buildProblem(build) {
    if (!build) {
        return `App Store Connect does not have build ${BUILD} of ${VERSION}. `
            + 'Send it with umpordez push-ios. If you just did, it takes '
            + 'some minutes to show there.';
    }
    const { processingState, expired, usesNonExemptEncryption } =
        build.attributes;
    if (['FAILED', 'INVALID'].includes(processingState)) {
        return `Apple refused build ${BUILD} (${processingState}): the `
            + 'reason is in the e-mail they sent. It needs a new build '
            + 'number.';
    }
    if (expired) {
        return `Build ${BUILD} expired in App Store Connect.`;
    }
    if (processingState === 'VALID'
        && typeof usesNonExemptEncryption !== 'boolean') {
        return `Build ${BUILD} does not say if it uses encryption: answer it `
            + 'in App Store Connect → TestFlight. To never be asked again, '
            + 'ITSAppUsesNonExemptEncryption in ios.infoPlist of app.json.';
    }
    return null;
}

async function openSubmission(call, appId, versionId) {
    const query = new URLSearchParams({
        'filter[app]': appId,
        'filter[platform]': 'IOS',
        'filter[state]': 'READY_FOR_REVIEW,UNRESOLVED_ISSUES'
    });
    const { data = [] } = await call('GET', `/reviewSubmissions?${query}`);
    if (data.some(({ attributes }) =>
        attributes.state === 'UNRESOLVED_ISSUES')) {
        return {
            problem: 'Apple refused the last submission and it is still open. '
                + 'Answer it and send it again in App Store Connect → App '
                + 'Review, where their message is.'
        };
    }
    const [submission] = data;
    if (!submission) {
        return { id: null, hasVersion: false };
    }
    const { data: all = [] } = await call(
        'GET', `/reviewSubmissions/${submission.id}/items`
            + '?include=appStoreVersion&limit=50'
    );
    const items = all.filter(item => item.attributes?.state !== 'REMOVED');
    const mine = items.filter(item =>
        item.relationships?.appStoreVersion?.data?.id === versionId);
    if (mine.length !== items.length) {
        return {
            problem: 'The draft submission in App Store Connect has other '
                + 'things in it (an event, a product page, another version), '
                + 'and they would go together. Send or remove them there.'
        };
    }
    return { id: submission.id, hasVersion: mine.length > 0 };
}

async function differentNotes(call, versionId) {
    const { data = [] } = await call(
        'GET', `/appStoreVersions/${versionId}/appStoreVersionLocalizations`
            + '?limit=50'
    );
    const wanted = appleNotes();
    const there = Object.fromEntries(data.map(({ id, attributes }) =>
        [attributes.locale, { id, text: clean(attributes.whatsNew) }]));
    return {
        absent: Object.keys(wanted).filter(locale => !there[locale]),
        extra: Object.keys(there).filter(locale =>
            !Object.hasOwn(wanted, locale) && !there[locale].text),
        changed: Object.entries(wanted)
            .filter(([locale, text]) =>
                there[locale] && there[locale].text !== text)
            .map(([locale, text]) => ({
                locale, text, id: there[locale].id
            }))
    };
}

async function checkApple() {
    const appId = appleAppId();
    const call = await appleApi();
    const { data: versions = [] } = await call(
        'GET', `/apps/${appId}/appStoreVersions`
            + '?filter[platform]=IOS&include=build&limit=200'
    );
    const version = versions
        .find(({ attributes }) => attributes.versionString === VERSION);
    if (!version) {
        return {
            problems: [`App Store Connect has no version ${VERSION}: `
                + 'umpordez store-listing --ios creates it, with its texts.']
        };
    }
    const state = version.attributes.appVersionState;
    const build = await findBuild(call, appId);
    const attached = version.relationships?.build?.data?.id ?? null;
    if (SENT_STATES.includes(state)) {
        const isSame = build && attached === build.id;
        return {
            state,
            isSent: true,
            problems: isSame ? [] : [`${VERSION} is already ${state} in the `
                + `App Store, and not with build ${BUILD}. To change it, `
                + 'remove it from review in App Store Connect.']
        };
    }
    if (!OPEN_STATES.includes(state)) {
        return {
            problems: [`${VERSION} is ${state} in App Store Connect: that is `
                + 'for you to see there.']
        };
    }
    const isFirst = !versions.some(({ attributes }) =>
        WAS_LIVE.includes(attributes.appVersionState));
    const notes = isFirst
        ? { absent: [], extra: [], changed: [] }
        : await differentNotes(call, version.id);
    const submission = await openSubmission(call, appId, version.id);
    const problems = [
        buildProblem(build),
        submission.problem,
        notes.absent.length ? `The version in App Store Connect has no `
            + `${notes.absent.join(', ')}: umpordez store-listing --ios`
            : null,
        notes.extra.length ? `App Store Connect has ${notes.extra.join(', ')} `
            + 'with no release notes, and store.config.json does not have '
            + 'that language.' : null
    ].filter(Boolean);
    return {
        state, call, appId, version, build, attached, submission, problems,
        notes: notes.changed, isSent: false
    };
}

function playListing(...rest) {
    return spawnSync(process.execPath, [
        join(REPO, 'scripts', 'play-listing.mjs'), ...rest
    ], { stdio: 'inherit' }).status;
}

function rolloutFlags() {
    return has('--rollout') ? ['--rollout', value('--rollout')] : [];
}

function checkPlay() {
    const status = playListing('--ready', CODE, ...rolloutFlags());
    const isSent = status === PLAY.inProduction;
    return {
        isSent,
        problems: isSent || status === PLAY.ready
            ? [] : ['Google Play is not ready: the reason is above.']
    };
}

async function tryCheck(check) {
    try {
        return await check();
    } catch (err) {
        return { problems: [err.message] };
    }
}

function showApple(apple) {
    if (apple.isSent) {
        console.log(`  App Store: already there, ${apple.state}`);
        return;
    }
    const isProcessing = apple.build.attributes.processingState !== 'VALID';
    const lines = [
        `build ${BUILD}: ${isProcessing ? 'Apple is still processing it'
            : 'ready'}${apple.attached === apple.build.id
            ? ', attached' : ', to be attached'}`,
        apple.notes.length
            ? `notes to update: ${apple.notes.map(n => n.locale).join(', ')}`
            : 'notes: the ones here',
        `once approved: ${apple.version.attributes.releaseType}`
    ];
    console.log(`  App Store: to send for review\n${lines
        .map(line => `    ${line}`).join('\n')}`);
}

function showPlan({ apple, play, repository, github }) {
    console.log(`\n${nameOf(VERSION, CODE, BUILD)}`);
    if (apple) {
        showApple(apple);
    }
    if (play) {
        console.log(play.isSent
            ? '  Google Play: already in production'
            : '  Google Play: to production, '
                + `${value('--rollout') ?? 100}% of the people`);
    }
    console.log(`  git: the tag ${TAG} ${repository.isTagged
        ? 'is there' : `on ${repository.commit.slice(0, 9)}`}`);
    console.log(`  GitHub: ${githubPlan(github)}`);
}

async function confirm() {
    if (has('--yes')) {
        return true;
    }
    if (!process.stdin.isTTY) {
        throw new Error('No terminal to ask in: run it again with --yes. '
            + 'Nothing was sent.');
    }
    const ask = createInterface({
        input: process.stdin, output: process.stdout
    });
    const answer = await ask.question('\nGo on? [y/N] ');
    ask.close();
    return /^[ys]/i.test(answer.trim());
}

async function waitForBuild(apple) {
    const since = Date.now();
    let { build } = apple;
    for (let i = 0; build?.attributes.processingState === 'PROCESSING'
        && i < BUILD_POLLS; i += 1) {
        console.log(`  Apple is processing build ${BUILD}, `
            + `${elapsed(since)}. Stopping here is safe.`);
        await sleep(BUILD_POLL);
        build = await findBuild(apple.call, apple.appId);
    }
    const problem = buildProblem(build)
        ?? (build.attributes.processingState === 'VALID' ? null
            : 'Apple is still processing the build: run this again later.');
    if (problem) {
        throw new Error(problem);
    }
    return build;
}

async function sendToApple(apple) {
    const { call, version, submission, appId } = apple;
    console.log('\n==> App Store');
    const build = await waitForBuild(apple);
    for (const { locale, id, text } of apple.notes) {
        console.log(`  notes of ${locale}`);
        await call('PATCH', `/appStoreVersionLocalizations/${id}`, {
            type: 'appStoreVersionLocalizations', id,
            attributes: { whatsNew: text }
        });
    }
    if (apple.attached !== build.id) {
        console.log(`  build ${BUILD} on version ${VERSION}`);
        await call(
            'PATCH', `/appStoreVersions/${version.id}/relationships/build`,
            { type: 'builds', id: build.id }
        );
    }
    const id = submission.id ?? (await call('POST', '/reviewSubmissions', {
        type: 'reviewSubmissions',
        attributes: { platform: 'IOS' },
        relationships: { app: { data: { type: 'apps', id: appId } } }
    })).data.id;
    if (!submission.hasVersion) {
        await call('POST', '/reviewSubmissionItems', {
            type: 'reviewSubmissionItems',
            relationships: {
                reviewSubmission: { data: { type: 'reviewSubmissions', id } },
                appStoreVersion: {
                    data: { type: 'appStoreVersions', id: version.id }
                }
            }
        });
    }
    await call('PATCH', `/reviewSubmissions/${id}`, {
        type: 'reviewSubmissions', id, attributes: { submitted: true }
    });
    return 'sent for review';
}

function sendToPlay() {
    console.log('\n==> Google Play');
    const status = playListing('--production', CODE, ...rolloutFlags());
    if (status === PLAY.notForReview) {
        return 'in production, NOT sent for review: Play Console → '
            + 'Publishing overview';
    }
    if (status !== 0) {
        throw new Error('The reason is above.');
    }
    return 'sent for review';
}

function tagRelease({ commit, isTagged }) {
    if (isTagged) {
        return `${TAG} was already there`;
    }
    const { isOk, why } = git('tag', '-a', TAG, commit,
        '-m', `release ${VERSION}`,
        '-m', `Android versionCode ${CODE}, iOS build ${BUILD}.`);
    if (!isOk) {
        throw new Error(why);
    }
    return `${TAG} on ${commit.slice(0, 9)}${has('--no-github')
        ? `. To push it: git push origin ${TAG}` : ''}`;
}

async function sendAll({ apple, play, repository, github }) {
    const steps = [
        ...(apple ? [['App Store', apple.isSent
            ? () => 'already there' : () => sendToApple(apple)]] : []),
        ...(play ? [['Google Play', play.isSent
            ? () => 'already there' : () => sendToPlay()]] : [])
    ];
    const report = [];
    let failed = 0;
    for (const [name, work] of steps) {
        if (failed) {
            report.push(`${name}: not started, nothing was sent`);
            continue;
        }
        try {
            report.push(`${name}: ${await work()}`);
        } catch (err) {
            failed += 1;
            console.error(`\n${err.message}`);
            report.push(`${name}: FAILED, the reason is above`);
        }
    }
    const isAnythingOut = !report[0].includes('FAILED');
    if (isAnythingOut) {
        try {
            report.push(`git: ${tagRelease(repository)}`);
        } catch (err) {
            failed += 1;
            report.push(`git: no tag, ${err.message}`);
        }
    }
    if (!github.isOff) {
        report.push(`GitHub: ${failed && github.isReady
            ? 'not started' : publishOnGithub(github)}`);
    }
    console.log(`\n${VERSION}\n${indented(report.join('\n'))}`);
    if (failed) {
        console.log('Run it again once it is fixed: it goes on from there.');
        process.exitCode = 1;
    }
}

async function main() {
    if (has('--help') || has('-h')) {
        console.log(HELP);
        return;
    }
    checkArgs();
    const isBoth = has('--ios') === has('--android');
    const stores = {
        ios: isBoth || has('--ios'), android: isBoth || has('--android')
    };
    console.log(`Checking ${nameOf(VERSION, CODE, BUILD)}`);
    const plan = { repository: checkRepository() };
    const notes = checkNotes(stores);
    if (stores.ios) {
        console.log('Asking the App Store');
        plan.apple = await tryCheck(checkApple);
    }
    if (stores.android) {
        console.log('Asking Google Play');
        plan.play = checkPlay();
    }
    const problems = [
        ...notes, ...Object.values(plan).flatMap(part => part.problems)
    ];
    if (problems.length) {
        throw new Error(`\nNot ready:\n\n${problems.join('\n\n')}\n\n`
            + 'Nothing was sent.');
    }
    plan.github = checkGithub(plan.repository);
    showPlan(plan);
    if (has('--dry')) {
        console.log('\nNothing was sent.');
        return;
    }
    const isDone = plan.repository.isTagged && !plan.github.isReady
        && [plan.apple, plan.play].every(part => !part || part.isSent);
    if (isDone) {
        console.log('\nNothing left to do.');
        return;
    }
    if (!await confirm()) {
        console.log('Nothing was sent.');
        return;
    }
    await sendAll(plan);
}

main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
});
