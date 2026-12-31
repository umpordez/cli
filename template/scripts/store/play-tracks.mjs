import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TRACK, changePlay, readPlay } from './google.mjs';
import {
    APP, APP_PATH, PLAY_LISTING, has, readJson, valueOf
} from './lib.mjs';

const NOT_ON_PLAY = 3;
const IN_PRODUCTION = 4;
const NOT_FOR_REVIEW = 5;
const track = valueOf('--track') ?? TRACK;
const versionName = readJson(join(APP, 'app.json')).expo.version;

function isEmptyDraft({ status, versionCodes, name }) {
    return status === 'draft' && !versionCodes?.length
        && name === versionName;
}

function hasBuild({ versionCodes = [] }, versionCode) {
    return versionCodes.includes(versionCode);
}

function notesOf(locales, versionCode, flag) {
    const releaseNotes = locales
        .map(locale => [locale, join(
            PLAY_LISTING, locale, 'changelogs', `${versionCode}.txt`
        )])
        .filter(([, file]) => existsSync(file))
        .map(([locale, file]) => ({
            language: locale, text: readFileSync(file, 'utf8').trim()
        }));
    if (!/^\d+$/.test(versionCode ?? '') || !releaseNotes.length) {
        throw new Error(`No changelogs/${versionCode}.txt in `
            + `${APP_PATH}/fastlane/metadata/android/<locale>/. `
            + `Usage: play-listing.mjs ${flag} <versionCode>`);
    }
    return releaseNotes;
}

function withNotes(releases, versionCode, releaseNotes) {
    const isSent = releases.some(release => hasBuild(release, versionCode));
    if (isSent) {
        return releases.map(release => hasBuild(release, versionCode)
            ? { ...release, releaseNotes }
            : release);
    }
    return [
        { name: versionName, status: 'draft', releaseNotes },
        ...releases.filter(release => !isEmptyDraft(release))
    ];
}

function sayNotes(releaseNotes) {
    console.log(`  the ${track} track, with notes in `
        + `${releaseNotes.length} languages`);
}

export async function startVersion(locales, versionCode) {
    const releaseNotes = notesOf(locales, versionCode, '--start');
    await changePlay(async edit => {
        sayNotes(releaseNotes);
        const { releases = [] } = await edit.get(`/tracks/${track}`);
        await edit.send('PUT', `/tracks/${track}`, {
            track, releases: withNotes(releases, versionCode, releaseNotes)
        });
    });
    console.log(`${versionName} is on the ${track} track of Google Play, `
        + `with notes in ${releaseNotes.map(n => n.language).join(', ')}.`);
}

export async function sendNotes(locales, versionCode) {
    const releaseNotes = notesOf(locales, versionCode, '--notes');
    await changePlay(async edit => {
        sayNotes(releaseNotes);
        const current = await edit.get(`/tracks/${track}`);
        const { releases = [] } = current;
        if (!releases.some(release => hasBuild(release, versionCode))) {
            throw new Error(`No release with versionCode ${versionCode} `
                + `on the ${track} track: upload the build first.`);
        }
        await edit.send('PUT', `/tracks/${track}`, {
            ...current,
            releases: withNotes(releases, versionCode, releaseNotes)
                .filter(release => !isEmptyDraft(release))
        });
    });
    console.log(`Release notes of ${versionCode} on ${track}: `
        + releaseNotes.map(note => note.language).join(', '));
}

async function findUploaded(edit, versionCode) {
    const { bundles = [] } = await edit.get('/bundles');
    return bundles.some(b => String(b.versionCode) === versionCode);
}

function tracksWith(tracks, versionCode) {
    return tracks
        .filter(({ releases = [] }) =>
            releases.some(release => hasBuild(release, versionCode)))
        .map(({ track: name }) => name);
}

export async function sayIfOnPlay(versionCode) {
    await readPlay(async edit => {
        const { tracks = [] } = await edit.get('/tracks');
        const names = tracksWith(tracks, versionCode);
        if (!names.length && !await findUploaded(edit, versionCode)) {
            console.log('Google Play does not have versionCode '
                + versionCode);
            process.exitCode = NOT_ON_PLAY;
            return;
        }
        console.log(`Google Play has versionCode ${versionCode}: `
            + (names.join(', ') || 'uploaded, on no track'));
    });
}

function isRolledOut({ status, userFraction } = {}) {
    return status === 'completed' || (status === 'inProgress'
        && (!has('--rollout')
            || userFraction === Number(valueOf('--rollout')) / 100));
}

async function readProduction(edit, versionCode) {
    const { tracks = [] } = await edit.get('/tracks');
    const isUploaded = await findUploaded(edit, versionCode);
    if (!isUploaded && !tracksWith(tracks, versionCode).length) {
        throw new Error(`Google Play does not have versionCode `
            + `${versionCode}: umpordez push android`);
    }
    const releases = tracks
        .find(({ track: name }) => name === 'production')?.releases ?? [];
    const newest = Math.max(0, ...releases
        .flatMap(release => release.versionCodes ?? []).map(Number));
    if (newest > Number(versionCode)) {
        throw new Error(`Production already has versionCode ${newest}, newer `
            + `than ${versionCode}.`);
    }
    const mine = releases.find(release => hasBuild(release, versionCode));
    if (mine?.status === 'halted' && !has('--rollout')) {
        throw new Error(`The rollout of ${versionCode} was halted. To go on `
            + 'with it, say for how many: --rollout <percent>');
    }
    return { releases, isOut: isRolledOut(mine) };
}

export async function sayIfReady(versionCode) {
    await readPlay(async edit => {
        const { isOut } = await readProduction(edit, versionCode);
        if (!isOut) {
            console.log(`versionCode ${versionCode} can go to production`);
            return;
        }
        console.log(`Production has versionCode ${versionCode}`);
        process.exitCode = IN_PRODUCTION;
    });
}

function productionReleases(releases, mine, percent) {
    if (percent === 100) {
        return [{ ...mine, status: 'completed' }];
    }
    const [versionCode] = mine.versionCodes;
    return [
        { ...mine, status: 'inProgress', userFraction: percent / 100 },
        ...releases.filter(release => release.status === 'completed'
            && !hasBuild(release, versionCode))
    ];
}

export async function sendToProduction(locales, versionCode) {
    const releaseNotes = notesOf(locales, versionCode, '--production');
    const percent = Number(valueOf('--rollout') ?? 100);
    if (!(percent > 0 && percent <= 100)) {
        throw new Error('--rollout takes a number from 1 to 100.');
    }
    const isForReview = await changePlay(async edit => {
        const { releases } = await readProduction(edit, versionCode);
        console.log(`  production: ${versionCode} for ${percent}%, with notes `
            + `in ${releaseNotes.length} languages`);
        await edit.send('PUT', '/tracks/production', {
            track: 'production',
            releases: productionReleases(releases, {
                name: versionName, versionCodes: [versionCode], releaseNotes
            }, percent)
        });
    });
    if (!isForReview) {
        process.exitCode = NOT_FOR_REVIEW;
    }
}
