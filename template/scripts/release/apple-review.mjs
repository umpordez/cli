import { setTimeout as sleep } from 'node:timers/promises';
import { appleApi, appleAppId } from '../store/apple.mjs';
import {
    STORE_CONFIG, elapsed, isStarter, readJson
} from '../store/lib.mjs';
import { BUILD, VERSION } from './version.mjs';

const OPEN_STATES = [
    'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'DEVELOPER_REJECTED',
    'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'
];
const SENT_STATES = [
    'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'PENDING_APPLE_RELEASE',
    'PENDING_DEVELOPER_RELEASE', 'PROCESSING_FOR_DISTRIBUTION',
    'READY_FOR_DISTRIBUTION'
];
const LIVE_STATES = ['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION'];
const BUILD_POLL_INTERVAL = 30 * 1000;
const MAX_BUILD_POLLS = 120;

function clean(text) {
    return (text ?? '').replaceAll('\r\n', '\n').trim();
}

export function isWritten(text) {
    return Boolean(clean(text)) && !isStarter(text);
}

export function appleNotes() {
    const { info = {} } = readJson(STORE_CONFIG).apple ?? {};
    return Object.fromEntries(Object.entries(info)
        .map(([locale, { releaseNotes }]) => [locale, clean(releaseNotes)]));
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
            + 'Send it with umpordez push ios. If you just did, it takes '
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

async function readOpenVersion(call, appId, version, isFirst) {
    const build = await findBuild(call, appId);
    const notes = isFirst
        ? { absent: [], extra: [], changed: [] }
        : await differentNotes(call, version.id);
    const submission = await openSubmission(call, appId, version.id);
    return {
        state: version.attributes.appVersionState,
        call, appId, version, build, submission,
        attached: attachedTo(version),
        notes: notes.changed,
        isSent: false,
        problems: [
            buildProblem(build),
            submission.problem,
            notes.absent.length ? `The version in App Store Connect has no `
                + `${notes.absent.join(', ')}: umpordez store-listing --ios`
                : null,
            notes.extra.length ? `App Store Connect has `
                + `${notes.extra.join(', ')} with no release notes, and `
                + 'store.config.json does not have that language.' : null
        ].filter(Boolean)
    };
}

function attachedTo(version) {
    return version.relationships?.build?.data?.id ?? null;
}

async function readSentVersion(call, appId, version) {
    const state = version.attributes.appVersionState;
    const build = await findBuild(call, appId);
    const isSame = build && attachedTo(version) === build.id;
    return {
        state,
        isSent: true,
        problems: isSame ? [] : [`${VERSION} is already ${state} in the `
            + `App Store, and not with build ${BUILD}. To change it, `
            + 'remove it from review in App Store Connect.']
    };
}

export async function checkApple() {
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
    if (SENT_STATES.includes(state)) {
        return readSentVersion(call, appId, version);
    }
    if (!OPEN_STATES.includes(state)) {
        return {
            problems: [`${VERSION} is ${state} in App Store Connect: that is `
                + 'for you to see there.']
        };
    }
    const isFirst = !versions.some(({ attributes }) =>
        LIVE_STATES.includes(attributes.appVersionState));
    return readOpenVersion(call, appId, version, isFirst);
}

async function waitForBuild({ call, appId, build: first }) {
    const since = Date.now();
    let build = first;
    let polls = 0;
    while (build?.attributes.processingState === 'PROCESSING'
        && polls < MAX_BUILD_POLLS) {
        console.log(`  Apple is processing build ${BUILD}, `
            + `${elapsed(since)}. Stopping here is safe.`);
        await sleep(BUILD_POLL_INTERVAL);
        build = await findBuild(call, appId);
        polls += 1;
    }
    const problem = buildProblem(build);
    if (problem) {
        throw new Error(problem);
    }
    if (build.attributes.processingState !== 'VALID') {
        throw new Error('Apple is still processing the build: run this '
            + 'again later.');
    }
    return build;
}

async function openReview(call, appId) {
    const { data } = await call('POST', '/reviewSubmissions', {
        type: 'reviewSubmissions',
        attributes: { platform: 'IOS' },
        relationships: { app: { data: { type: 'apps', id: appId } } }
    });
    return data.id;
}

export async function sendToApple(apple) {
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
    const id = submission.id ?? await openReview(call, appId);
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
