#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { appleApi, appleAppId } from './apple.mjs';
import {
    APP, APP_PATH, SHOTS, STORE_CONFIG, answerTo, fileSize, language,
    readJson
} from './lib.mjs';

const HELP = `store-creatives: sends the header of the product page and the
image of the search results to the App Store, in every language.

  node scripts/store/store-creatives.mjs          asks first
  node scripts/store/store-creatives.mjs --dry    says what would be sent
  node scripts/store/store-creatives.mjs --check  what the open version has
  node scripts/store/store-creatives.mjs --yes    does not ask

The images, from ${APP_PATH}/screenshots/store/:

  header/<locale>.png   3840x1646, what matters inside 1646x661 at
                        x 1097, y 493
  search/<locale>.png   3840x2560, what matters inside 2168x1030 at
                        x 836, y 765. It takes the place of the
                        screenshots in the search results

<locale> is the one of store.config.json, or only its language. No alpha.
They go in the version that is open in App Store Connect, and to review
with it. An image that is there already is skipped. People see them from
iOS 27 on.`;

const FLAGS = ['--dry', '--check', '--yes', '--help', '-h'];
const GROUP = 'DEFAULT_PROFILE';
const KINDS = {
    header: { type: 'PRODUCT_PAGE_HEADER_ASSET', width: 3840, height: 1646 },
    search: {
        type: 'APP_STORE_SEARCH_RESULTS_ASSET', width: 3840, height: 2560
    }
};
const OPEN_STATES = [
    'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED',
    'METADATA_REJECTED', 'INVALID_BINARY'
];
const OPAQUE = 2;
const UPLOAD_SECONDS = 240;
const POLL = 3000;
const POLLS = 100;

const args = process.argv.slice(2);
const has = flag => args.includes(flag);

function fileOf(kind, locale) {
    return [locale, language(locale)]
        .map(name => join(SHOTS, kind, `${name}.png`))
        .find(existsSync);
}

function readImage(kind, locale) {
    const file = fileOf(kind, locale);
    if (!file) {
        return null;
    }
    const bytes = readFileSync(file);
    const { width, height, type } = KINDS[kind];
    const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    if (size[0] !== width || size[1] !== height || bytes[25] !== OPAQUE) {
        throw new Error(`${file}: it must be ${width}x${height} with no `
            + `alpha, and it is ${size.join('x')}, color type ${bytes[25]}.`);
    }
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const name = basename(file, extname(file));
    return {
        kind, locale, type, bytes, reference: `${kind} ${name} ${hash}`,
        fileName: `${kind}-${name}.png`
    };
}

function readImages() {
    const locales = Object.keys(readJson(STORE_CONFIG).apple?.info ?? {});
    return locales.flatMap(locale => Object.keys(KINDS)
        .map(kind => readImage(kind, locale)).filter(Boolean));
}

async function openVersion(call) {
    const { data = [] } = await call(
        'GET', `/apps/${appleAppId()}/appStoreVersions`
            + '?filter[platform]=IOS&limit=20'
    );
    const version = data.find(({ attributes }) =>
        OPEN_STATES.includes(attributes.appVersionState));
    if (!version) {
        throw new Error('No version is open in App Store Connect: these '
            + 'images only go in one that was not sent yet. The pre-release '
            + 'opens the next one.');
    }
    return version;
}

async function readPlacements(call, localization) {
    const { data = [], included = [] } = await call(
        'GET', `/appStoreVersionLocalizations/${localization.id}/placements`
            + `?filter[placementType]=${Object.values(KINDS)
                .map(({ type }) => type).join(',')}&include=image`
    );
    return data.map(({ id, attributes, relationships }) => ({
        id,
        type: attributes.placementType,
        state: attributes.state,
        reference: included.find(image =>
            image.id === relationships?.image?.data?.id)
            ?.attributes.referenceName ?? 'made by hand'
    }));
}

async function readStore(call) {
    const version = await openVersion(call);
    const { data = [] } = await call(
        'GET', `/appStoreVersions/${version.id}/appStoreVersionLocalizations`
            + '?limit=50'
    );
    const localizations = [];
    for (const { id, attributes } of data) {
        localizations.push({
            id,
            locale: attributes.locale,
            placements: await readPlacements(call, { id })
        });
    }
    return { version: version.attributes.versionString, localizations };
}

async function uploadParts(operations, bytes) {
    for (const { method, url, offset, length, requestHeaders } of operations) {
        const { isOk, status, body } = await answerTo(url, {
            method,
            headers: Object.fromEntries(
                requestHeaders.map(({ name, value }) => [name, value])
            ),
            body: bytes.subarray(offset, offset + length)
        }, UPLOAD_SECONDS);
        if (!isOk) {
            throw new Error(`The upload stopped: ${status ?? body}`);
        }
    }
}

async function waitForImage(call, id) {
    for (let i = 0; i < POLLS; i += 1) {
        const { data } = await call('GET', `/appAssetLibraryImages/${id}`);
        const { state, stateDetails } = data.attributes;
        if (state === 'FAILED') {
            throw new Error('Apple refused the image: '
                + JSON.stringify(stateDetails));
        }
        if (!['AWAITING_UPLOAD', 'UPLOAD_COMPLETE'].includes(state)) {
            return;
        }
        await sleep(POLL);
    }
    throw new Error('Apple is still processing the image: run this again.');
}

async function upload(call, library, { bytes, fileName, reference }) {
    const { data } = await call('POST', '/appAssetLibraryImages', {
        type: 'appAssetLibraryImages',
        attributes: {
            fileName, fileSize: bytes.length, category: 'CREATIVE_ASSETS',
            referenceName: reference
        },
        relationships: {
            assetLibrary: { data: { type: 'appAssetLibraries', id: library } }
        }
    });
    await uploadParts(data.attributes.uploadOperations, bytes);
    await call('PATCH', `/appAssetLibraryImages/${data.id}`, {
        type: 'appAssetLibraryImages', id: data.id,
        attributes: { uploaded: true }
    });
    await waitForImage(call, data.id);
    return data.id;
}

async function place(call, { type }, imageId, localization) {
    for (const old of localization.placements.filter(p => p.type === type)) {
        await call('DELETE', `/appAssetLibraryPlacements/${old.id}`);
    }
    await call('POST', '/appAssetLibraryPlacements', {
        type: 'appAssetLibraryPlacements',
        attributes: { placementType: type, placementGroup: GROUP },
        relationships: {
            image: { data: { type: 'appAssetLibraryImages', id: imageId } },
            appStoreVersionLocalization: {
                data: {
                    type: 'appStoreVersionLocalizations', id: localization.id
                }
            }
        }
    });
}

async function readLibrary(call) {
    const { data } = await call('GET', `/apps/${appleAppId()}/assetLibrary`);
    const { data: images = [] } = await call(
        'GET', `/appAssetLibraries/${data.id}/images`
            + '?filter[category]=CREATIVE_ASSETS&limit=200'
    );
    const ready = images.filter(({ attributes }) => ![
        'AWAITING_UPLOAD', 'UPLOAD_COMPLETE', 'FAILED', 'ARCHIVED'
    ].includes(attributes.state));
    return {
        id: data.id,
        images: new Map(ready.map(({ id, attributes }) =>
            [attributes.referenceName, id]))
    };
}

function show({ version, localizations }) {
    console.log(`Version ${version} in App Store Connect`);
    for (const { locale, placements } of localizations) {
        const each = Object.entries(KINDS).map(([kind, { type }]) => {
            const mine = placements.find(p => p.type === type);
            return `${kind} ${mine ? `"${mine.reference}" ${mine.state}`
                : 'none'}`;
        });
        console.log(`  ${locale}: ${each.join(', ')}`);
    }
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
    const answer = await ask.question('\nSend them to the App Store? [y/N] ');
    ask.close();
    return /^[ys]/i.test(answer.trim());
}

function planOf(images, { localizations }) {
    return images.flatMap(image => {
        const localization = localizations
            .find(({ locale }) => locale === image.locale);
        if (!localization) {
            throw new Error(`The open version has no ${image.locale}: `
                + 'umpordez store-listing --ios');
        }
        const isThere = localization.placements.some(p =>
            p.type === image.type && p.reference === image.reference);
        return isThere ? [] : [{ image, localization }];
    });
}

async function send(call, plan) {
    const library = await readLibrary(call);
    for (const { image, localization } of plan) {
        const name = `${image.locale} ${image.kind}`;
        let id = library.images.get(image.reference);
        if (!id) {
            console.log(`  ${name}, ${fileSize(image.bytes.length)}`);
            id = await upload(call, library.id, image);
            library.images.set(image.reference, id);
        }
        await place(call, image, id, localization);
        console.log(`  ${name}: in its place`);
    }
}

async function main() {
    const strange = args.find(arg => !FLAGS.includes(arg));
    if (strange) {
        throw new Error(`Unknown argument: ${strange}. See --help. Nothing `
            + 'was sent.');
    }
    if (has('--help') || has('-h')) {
        console.log(HELP);
        return;
    }
    const images = readImages();
    if (!images.length && !has('--check')) {
        console.log(`No image in ${APP_PATH}/screenshots/store/header or `
            + 'search: nothing to send.');
        return;
    }
    const { version } = readJson(join(APP, 'app.json')).expo;
    console.log(`App Store header and search images, ${version}`);
    const call = await appleApi();
    const store = await readStore(call);
    if (has('--check')) {
        show(store);
        return;
    }
    const plan = planOf(images, store);
    console.log(`Version ${store.version}: ${plan.length} to send, `
        + `${images.length - plan.length} already there`);
    for (const { image } of plan) {
        console.log(`  ${image.locale} ${image.kind}`);
    }
    if (!plan.length || has('--dry') || !await confirm()) {
        console.log('Nothing was sent.');
        return;
    }
    await send(call, plan);
    show(await readStore(call));
}

main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
});
