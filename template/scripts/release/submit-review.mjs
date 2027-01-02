#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    APP_PATH, PLAY_LISTING, REPO, STORE_CONFIG, confirm, has, playLocales,
    readJson, valueOf
} from '../store/lib.mjs';
import {
    appleNotes, checkApple, isWritten, sendToApple
} from './apple-review.mjs';
import { BUILD, CODE, VERSION, nameOf } from './version.mjs';

const HELP = `release mobile: sends the version of app.json for review,
in both stores, and tags the repository. It comes after pre-release and
push, and builds nothing.

  umpordez release mobile    both stores, asks first

  --ios            only the App Store
  --android        only Google Play
  --dry            checks everything, changes nothing
  --rollout 10     on Google Play, for 10% of the people. Later,
                   --android --rollout 100
  --at <commit>    the commit the builds were made from, when it is not
                   the one of pre-release
  --no-github      no release on GitHub: the tag stays here
  --yes            does not ask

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
  and umpordez release github does it later. With --no-github nothing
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
const PLAY_EXIT_CODES = { ready: 0, inProduction: 4, notForReview: 5 };

const APP_NAME = process.env.UMPORDEZ_APP_NAME;
const TAG = `${APP_NAME ? `${APP_NAME}-` : ''}v${VERSION}`;
const GITHUB = join(import.meta.dirname, '..', 'github-release.mjs');
const RELEASE_COMMAND = `umpordez release github ${VERSION}${APP_NAME
    ? ` --app ${APP_NAME}` : ''}`;

function checkArgs() {
    const args = process.argv.slice(2);
    const strange = args.find((arg, i) =>
        !FLAGS.includes(arg) && !VALUED.includes(args[i - 1]));
    if (strange) {
        throw new Error(`Unknown argument: ${strange}\n`
            + 'Try: umpordez release mobile --help');
    }
    const rollout = Number(valueOf('--rollout') ?? 100);
    if (!(rollout > 0 && rollout <= 100)) {
        throw new Error('--rollout takes a number from 1 to 100.');
    }
    if (has('--rollout') && has('--ios') && !has('--android')) {
        throw new Error('--rollout is only for Google Play.');
    }
    if (has('--at') && (valueOf('--at') ?? '--').startsWith('--')) {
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

function numbersAt(commit) {
    const { isOk, out } = git('show', `${commit}:./${APP_PATH}/app.json`);
    if (!isOk) {
        return 'no app.json';
    }
    const then = JSON.parse(out).expo;
    return nameOf(then.version, then.android?.versionCode,
        then.ios?.buildNumber);
}

function indented(text) {
    return text.split('\n').map(line => `  ${line}`).join('\n');
}

function checkRepository() {
    const status = git('status', '--porcelain', '--', '.');
    if (!status.isOk) {
        return { problems: [`git: ${status.why}`] };
    }
    const problems = status.out
        ? [`Not everything is committed:\n${indented(status.out)}`] : [];
    const tagged = commitOf(`refs/tags/${TAG}`);
    const asked = has('--at') ? commitOf(valueOf('--at')) : null;
    if (has('--at') && !asked) {
        problems.push(`No commit ${valueOf('--at')} here.`);
        return { problems };
    }
    if (tagged && asked && tagged !== asked) {
        problems.push(`The tag ${TAG} is already on ${tagged.slice(0, 9)}, `
            + `not on ${valueOf('--at')}.`);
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
                || 'umpordez release github --dry tells why'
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
        : `no release, ${why}\n    Later: ${RELEASE_COMMAND}`;
}

function publishOnGithub({ isThere, isReady, why }) {
    if (isThere) {
        return `the release ${TAG} was already there`;
    }
    if (!isReady) {
        return `no release, ${why}\n  Later: ${RELEASE_COMMAND}`;
    }
    console.log('\n==> GitHub');
    return githubRelease('inherit', '--yes').status === 0
        ? `the release ${TAG} is published`
        : `NOT published, the reason is above. Later: ${RELEASE_COMMAND}`;
}

function missingAppleNotes() {
    const { version } = readJson(STORE_CONFIG).apple ?? {};
    return [
        ...(version === VERSION
            ? [] : [`store.config.json is of version ${version}`]),
        ...Object.entries(appleNotes())
            .filter(([, text]) => !isWritten(text))
            .map(([locale]) => `App Store ${locale}`)
    ];
}

function hasPlayNote(locale) {
    const file = join(PLAY_LISTING, locale, 'changelogs', `${CODE}.txt`);
    return existsSync(file) && isWritten(readFileSync(file, 'utf8'));
}

function missingPlayNotes() {
    const locales = playLocales();
    return (locales.length ? locales : ['any language'])
        .filter(locale => !hasPlayNote(locale))
        .map(locale => `Google Play ${locale}, changelogs/${CODE}.txt`);
}

function checkNotes(stores) {
    const missing = [
        ...(stores.ios ? missingAppleNotes() : []),
        ...(stores.android ? missingPlayNotes() : [])
    ];
    return missing.length
        ? [`The release notes of ${VERSION} are not all here:\n`
            + `${indented(missing.join('\n'))}\n`
            + 'umpordez pre-release --current writes them.']
        : [];
}

function playListing(...rest) {
    return spawnSync(process.execPath, [
        join(REPO, 'scripts/store/play-listing.mjs'), ...rest
    ], { stdio: 'inherit' }).status;
}

function rolloutFlags() {
    return has('--rollout') ? ['--rollout', valueOf('--rollout')] : [];
}

function checkPlay() {
    const status = playListing('--ready', CODE, ...rolloutFlags());
    const isSent = status === PLAY_EXIT_CODES.inProduction;
    return {
        isSent,
        problems: isSent || status === PLAY_EXIT_CODES.ready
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
                + `${valueOf('--rollout') ?? 100}% of the people`);
    }
    console.log(`  git: the tag ${TAG} ${repository.isTagged
        ? 'is there' : `on ${repository.commit.slice(0, 9)}`}`);
    console.log(`  GitHub: ${githubPlan(github)}`);
}

function sendToPlay() {
    console.log('\n==> Google Play');
    const status = playListing('--production', CODE, ...rolloutFlags());
    if (status === PLAY_EXIT_CODES.notForReview) {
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

function storeSteps({ apple, play }) {
    return [
        [apple, 'App Store', sendToApple],
        [play, 'Google Play', sendToPlay]
    ].filter(([store]) => store);
}

async function sendToStores(plan) {
    const report = [];
    let isFailed = false;
    for (const [store, name, send] of storeSteps(plan)) {
        if (isFailed) {
            report.push(`${name}: not started, nothing was sent`);
            continue;
        }
        try {
            report.push(`${name}: ${store.isSent
                ? 'already there' : await send(store)}`);
        } catch (err) {
            isFailed = true;
            console.error(`\n${err.message}`);
            report.push(`${name}: FAILED, the reason is above`);
        }
    }
    return { report, isFailed };
}

function tryTag(repository) {
    try {
        return { said: `git: ${tagRelease(repository)}`, isFailed: false };
    } catch (err) {
        return { said: `git: no tag, ${err.message}`, isFailed: true };
    }
}

async function sendAll(plan) {
    const { repository, github } = plan;
    const { report, isFailed: isStoreFailed } = await sendToStores(plan);
    const isNothingOut = report[0].includes('FAILED');
    const tag = isNothingOut ? null : tryTag(repository);
    const isFailed = isStoreFailed || Boolean(tag?.isFailed);
    const all = [
        ...report,
        ...(tag ? [tag.said] : []),
        ...(github.isOff ? [] : [`GitHub: ${isFailed && github.isReady
            ? 'not started' : publishOnGithub(github)}`])
    ];
    console.log(`\n${VERSION}\n${indented(all.join('\n'))}`);
    if (isFailed) {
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
    if (!has('--yes') && !await confirm('Go on?')) {
        console.log('Nothing was sent.');
        return;
    }
    await sendAll(plan);
}

main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
});
