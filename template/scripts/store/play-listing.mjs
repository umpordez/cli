#!/usr/bin/env node

import { createHash, createSign } from 'node:crypto';
import {
    existsSync, mkdirSync, readFileSync, statSync, writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    APP, APP_PATH, PLAY_DETAILS, PLAY_LISTING, REPO, SHOTS, STORE_CONFIG,
    answerTo, appLocales, count, elapsed, fileSize, images, language,
    matchLocale, playLocales, readJson, saveImages, whileWaiting
} from './lib.mjs';

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
const value = flag => has(flag) ? args[args.indexOf(flag) + 1] : undefined;

const HELP = `play-listing: the Google Play listing through the Play Developer
API, every language in one edit. No fastlane, no dependency: the
service account key signs its own token.

  node scripts/store/play-listing.mjs             send the listing
  node scripts/store/play-listing.mjs --dry       say what would be sent
  node scripts/store/play-listing.mjs --graphic   only the feature graphic
  node scripts/store/play-listing.mjs --check     print what Play has now
  node scripts/store/play-listing.mjs --pull      write what Play has now
                                                  over the files here
  node scripts/store/play-listing.mjs --start 12  a draft release with the
                                                  notes of versionCode 12,
                                                  before its build is there
  node scripts/store/play-listing.mjs --notes 12  release notes of the
                                                  build with versionCode 12
  node scripts/store/play-listing.mjs --on-play 12
                                                  is versionCode 12 there?
  node scripts/store/play-listing.mjs --ready 12  can versionCode 12 go to
                                                  production?
  node scripts/store/play-listing.mjs --production 12
                                                  puts it there, for review

What goes, from ${APP_PATH}/:

- texts: fastlane/metadata/android/<locale>/title.txt,
  short_description.txt and full_description.txt;
- images: screenshots/store/android/<language>/ (phone),
  androidtablet/<language>/ (7" and 10" tablet) and
  feature-graphic/<language>.png, all made by ./scripts/shots/shots.sh,
  and assets/icon.png at 512 px. A kind with no file here is left
  as Play has it, and so is one whose images are already the same
  there, in the same order. One that differs is replaced whole.
  Play takes 8 of each kind: the first 8 go;
- contact e-mail and website: what store.config.json gives Apple
  (apple.review.email, marketingUrl); default language: the app's.
  fastlane/metadata/android/details.json, which --pull writes, wins.

--pull sends nothing: it writes the texts, the contact and the notes of
the release in production as Play has them. Images are written only
where there is none here; --images replaces the ones here. With
--missing a text that is here stays too.

--check sends nothing: it prints the texts, image counts, contact
and the version codes on each track as Play has them, next to what
is here. --start opens this version on the track as a draft that
nobody but you sees, and a second run only updates its notes.
--notes writes changelogs/<versionCode>.txt of every locale
on the release that carries that build (release-android.sh calls it
after the upload; --track picks another track than eas.json's) and
takes the empty draft of --start away.

--on-play sends nothing: it names the track that has that build and
ends with 0, or ends with 3 when Google Play does not have it.

--ready and --production are what \`umpordez release mobile\` calls. The
first sends nothing: it ends with 0, or with 4 when production has that
build already. The second puts the build on the production track with its
notes, for everybody or for --rollout <percent>, and ends with 5 when
Google saved it without sending it for review.

The key is the file eas.json names in
submit.production.android.serviceAccountKeyPath. Only the console
can do the rest: category, privacy policy URL, content rating, data
safety, target audience, ads, app access (STORE.md).`;

if (has('--help') || has('-h')) {
    console.log(HELP);
    process.exit(0);
}

const NOT_ON_PLAY = 3;
const IN_PRODUCTION = 4;
const NOT_FOR_REVIEW = 5;
const VALUED = [
    '--start', '--notes', '--on-play', '--track', '--ready', '--production',
    '--rollout'
];
const FLAGS = [
    '--dry', '--check', '--pull', '--images', '--missing', '--graphic',
    ...VALUED
];
const strange = args.find((arg, i) => !FLAGS.includes(arg)
    && !VALUED.includes(args[i - 1]));
if (strange) {
    console.error(`Unknown argument: ${strange}. Nothing was sent.\n`
        + 'Try: node scripts/store/play-listing.mjs --help');
    process.exit(1);
}

const API = 'https://androidpublisher.googleapis.com';
const ICON = join(APP, 'assets', 'icon.png');
const ICON_SIZE = 512;
const RETRIES = 3;
const RETRY_WAIT = 2000;
const REQUEST_SECONDS = 60;
const UPLOAD_SECONDS = 240;
const COMMIT_SECONDS = 180;
const DROP_SECONDS = 20;
const PLAY_SHOTS = 8;
const JSON_BODY = { 'Content-Type': 'application/json' };
const KINDS = {
    icon: 'icon',
    featureGraphic: 'feature graphic',
    phoneScreenshots: 'phone',
    sevenInchScreenshots: '7" tablet',
    tenInchScreenshots: '10" tablet'
};
const TEXTS = {
    title: ['title', 30],
    shortDescription: ['short_description', 80],
    fullDescription: ['full_description', 4000]
};

const android = readJson(join(APP, 'eas.json'))
    .submit?.production?.android ?? {};
const packageName = android.applicationId
    ?? readJson(join(APP, 'app.json')).expo.android.package;
const keyFile = resolve(
    APP, android.serviceAccountKeyPath ?? './google-play-key.json'
);
const here = file => relative(REPO, file);

function graphic(locale) {
    const dir = join(SHOTS, 'feature-graphic');
    return [locale, language(locale), 'feature-graphic']
        .flatMap(name => ['png', 'jpg', 'jpeg']
            .map(type => join(dir, `${name}.${type}`)))
        .filter(existsSync)
        .slice(0, 1);
}

function listing(locale) {
    const shots = preset => images(preset, locale).slice(0, PLAY_SHOTS);
    const tablet = shots('androidtablet');
    return {
        texts: Object.fromEntries(Object.entries(TEXTS).map(
            ([field, [name]]) => [field, readFileSync(
                join(PLAY_LISTING, locale, `${name}.txt`), 'utf8'
            ).trim()]
        )),
        images: {
            icon: existsSync(ICON) ? [ICON] : [],
            featureGraphic: graphic(locale),
            phoneScreenshots: shots('android'),
            sevenInchScreenshots: tablet,
            tenInchScreenshots: tablet
        }
    };
}

function details(locales) {
    if (existsSync(PLAY_DETAILS)) {
        return readJson(PLAY_DETAILS);
    }
    const { apple = {} } = existsSync(STORE_CONFIG)
        ? readJson(STORE_CONFIG)
        : {};
    const email = apple.review?.email;
    const website = Object.values(apple.info ?? {})[0]?.marketingUrl;
    return {
        defaultLanguage: matchLocale(locales, appLocales()[0])
            ?? locales[0],
        ...(email?.includes('@') ? { contactEmail: email } : {}),
        ...(website ? { contactWebsite: website } : {})
    };
}

async function storeIcon() {
    const { dataUri, renderPng } = await import('../shots/lib.mjs');
    return renderPng(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" `
        + `height="${ICON_SIZE}"><image width="${ICON_SIZE}" `
        + `height="${ICON_SIZE}" href="${dataUri(readFileSync(ICON))}"/>`
        + '</svg>'
    );
}

function counts(byKind) {
    return Object.entries(KINDS)
        .map(([kind, name]) => `${name} ${byKind[kind]}`).join(', ');
}

function dry(locales) {
    console.log(`${packageName}, key ${here(keyFile)}`
        + (existsSync(keyFile) ? '' : ' (not there yet)'));
    for (const locale of locales) {
        const { texts, images: files } = listing(locale);
        console.log(`  ${locale}: "${texts.title}"`);
        console.log(`    ${Object.entries(TEXTS).map(([field, [name, max]]) =>
            `${name} ${count(texts[field])}/${max}`).join(', ')}`);
        console.log(`    ${counts(Object.fromEntries(Object.entries(files)
            .map(([kind, list]) => [kind, list.length])))}`);
    }
    console.log(`  details: ${JSON.stringify(details(locales))}`);
    console.log('Nothing sent. A kind of image with 0 files is left as '
        + 'Play has it.');
}

const HINTS = [
    [/has not been used in project|it is disabled|accessNotConfigured/i,
        'Turn on the "Google Play Android Developer API" in the Google '
        + 'Cloud project of the service account, wait a few minutes and '
        + 'run this again.'],
    [/caller does not have permission|permissionDenied/i,
        'The service account has no access to this app. Play Console → '
        + 'Users and permissions → invite the client_email of the key '
        + 'file, with the permissions of this app to edit the store '
        + 'presence and manage releases. It can take some hours to '
        + 'apply.'],
    [/package not found|applicationNotFound|no application was found/i,
        `Play has no app with the package ${packageName} yet. Create `
        + 'the app in the Play Console and upload its first .aab by '
        + 'hand (Testing → Internal testing): the package exists for '
        + 'the API only after that upload.'],
    [/invalid_grant|invalid_client/i,
        'Google refused the key: it was deleted or replaced, or this '
        + 'machine\'s clock is wrong. Make a new JSON key for the '
        + 'service account and save it over the file.']
];

function explain(what, status, body) {
    const hint = HINTS.find(([pattern]) => pattern.test(body))?.[1];
    return `${what}: ${status} ${body.slice(0, 600)}`
        + (hint ? `\n\n${hint}` : '');
}

class NoAnswer extends Error {}

class LostCommit extends Error {}

async function request(
    what, url, options, { seconds = REQUEST_SECONDS, retries = RETRIES } = {}
) {
    for (let attempt = 1; ; attempt += 1) {
        const { isOk, status, body } = await whileWaiting(
            'Google', () => answerTo(url, options, seconds)
        );
        if (isOk) {
            return body ? JSON.parse(body) : {};
        }
        const message = explain(what, status ?? 'no answer,', body);
        if (status !== null && status < 500) {
            throw new Error(message);
        }
        if (attempt > retries) {
            throw new NoAnswer(message);
        }
        console.log(`  ${what}: ${status ?? body}, trying again `
            + `(${attempt} of ${retries})`);
        await sleep(attempt * RETRY_WAIT);
    }
}

async function token() {
    const key = readJson(keyFile);
    const now = Math.floor(Date.now() / 1000);
    const base64url = data =>
        Buffer.from(JSON.stringify(data)).toString('base64url');
    const claim = `${base64url({ alg: 'RS256', typ: 'JWT' })}.`
        + base64url({
            iss: key.client_email,
            scope: 'https://www.googleapis.com/auth/androidpublisher',
            aud: key.token_uri,
            iat: now,
            exp: now + 600
        });
    const signature = createSign('RSA-SHA256').update(claim)
        .sign(key.private_key, 'base64url');
    const data = await request('token', key.token_uri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: `${claim}.${signature}`
        })
    });
    return data.access_token;
}

async function withEdit(work) {
    console.log('  signing in to Google');
    const bearer = { Authorization: `Bearer ${await token()}` };
    const app = `/androidpublisher/v3/applications/${packageName}`;
    const api = (method, url, body, headers = {}, limits = {}) =>
        request(limits.what ?? `${method} ${url.split(packageName)[1]}`, url, {
            method, body, headers: { ...bearer, ...headers }
        }, limits);
    console.log('  opening an edit: nothing changes on Play until it is '
        + 'saved at the end');
    const { id } = await api('POST', `${API}${app}/edits`);
    const edit = `${API}${app}/edits/${id}`;
    const call = (method, path, body, headers) =>
        api(method, `${edit}${path}`, body, headers);
    const upload = (what, path, bytes, type) => api(
        'POST', `${API}/upload${app}/edits/${id}${path}?uploadType=media`,
        bytes, { 'Content-Type': type },
        { what, seconds: UPLOAD_SECONDS, retries: 0 }
    );
    const drop = () => api('DELETE', edit, undefined, {}, {
        seconds: DROP_SECONDS, retries: 0
    }).catch(err => {
        console.error(`The edit stays open, unpublished, until Google `
            + `drops it: ${err.message}`);
    });
    try {
        if (await work(call, upload)) {
            return await commit(api, edit);
        }
    } catch (err) {
        if (!(err instanceof LostCommit)) {
            console.error('  stopped: nothing changed on Google Play');
            await drop();
        }
        throw err;
    }
    await drop();
    return false;
}

async function sendCommit(api, url) {
    try {
        await api('POST', url, undefined, {}, {
            what: 'saving the edit', seconds: COMMIT_SECONDS, retries: 0
        });
    } catch (err) {
        throw err instanceof NoAnswer
            ? new LostCommit(`${err.message}\n\nGoogle may have saved it or `
                + 'not: all of it or nothing, never a part. It was not sent '
                + 'twice. See what Play has with\n  node '
                + 'scripts/store/play-listing.mjs --check\nand run this again '
                + 'if '
                + 'it is not there: that is safe.')
            : err;
    }
}

async function commit(api, edit) {
    console.log('  saving the edit: Google checks all of it, it can take '
        + 'a minute');
    try {
        await sendCommit(api, `${edit}:commit`);
        return true;
    } catch (err) {
        if (err instanceof LostCommit
            || !/changesNotSentForReview/.test(err.message)) {
            throw err;
        }
        await sendCommit(api, `${edit}:commit?changesNotSentForReview=true`);
        console.log('Saved, not sent for review: Play Console → '
            + 'Publishing overview → send the changes.');
        return false;
    }
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function countArrived({ call, path }, expected) {
    const { images: there = [] } = await call('GET', path);
    if (there.length === expected || there.length === expected + 1) {
        return there.length;
    }
    await call('DELETE', path);
    return 0;
}

async function uploadInOrder(set) {
    const { call, upload, path, files, name } = set;
    let at = 0;
    let failures = 0;
    while (at < files.length) {
        const { bytes, type } = files[at];
        const what = `${name} ${at + 1}/${files.length}`;
        console.log(`  ${what}, ${fileSize(bytes.length)}`);
        try {
            await upload(what, path, bytes, type);
            at += 1;
        } catch (err) {
            failures += 1;
            if (!(err instanceof NoAnswer) || failures > RETRIES) {
                throw err;
            }
            console.log(`  ${err.message}\n  looking at what arrived, to go `
                + `on from there (${failures} of ${RETRIES})`);
            await sleep(failures * RETRY_WAIT);
            at = await countArrived(set, at);
        }
    }
    if (failures) {
        const { images: there = [] } = await call('GET', path);
        if (there.length !== files.length) {
            throw new Error(`${name}: Play has ${there.length} images and `
                + `${files.length} were sent. Run this again.`);
        }
    }
}

async function sendImages(set) {
    const { call, path, files, name } = set;
    const { images: remote = [] } = await call('GET', path);
    const isSame = remote.length === files.length && files.every(
        ({ bytes }, i) => sha256(bytes) === remote[i].sha256
    );
    if (isSame) {
        console.log(`  ${name}: ${files.length} already the same on Play, `
            + 'skipped');
        return `${files.length} (the same)`;
    }
    await call('DELETE', path);
    await uploadInOrder(set);
    return remote.length
        ? `${files.length} (in place of ${remote.length})`
        : files.length;
}

function showPlan(locales) {
    const files = locales
        .flatMap(locale => Object.values(listing(locale).images).flat());
    const bytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
    console.log(`${packageName} in ${locales.join(', ')}: up to `
        + `${files.length} images, ${fileSize(bytes)}. They go one at a `
        + 'time, and a set that is the same on Play is skipped.');
}

async function send(locales) {
    const since = Date.now();
    showPlan(locales);
    const icon = existsSync(ICON) ? await storeIcon() : null;
    await withEdit(async (call, upload) => {
        const current = (await call('GET', '/listings')).listings ?? [];
        for (const locale of locales) {
            const localeSince = Date.now();
            const { texts, images: files } = listing(locale);
            console.log(`  ${locale} texts`);
            await call('PUT', `/listings/${locale}`, JSON.stringify({
                language: locale,
                ...texts,
                video: current.find(l => l.language === locale)?.video
            }), JSON_BODY);

            const sent = {};
            for (const [kind, list] of Object.entries(files)) {
                sent[kind] = list.length
                    ? await sendImages({
                        call,
                        upload,
                        path: `/listings/${locale}/${kind}`,
                        name: `${locale} ${KINDS[kind]}`,
                        files: list.map(file => ({
                            bytes: file === ICON ? icon : readFileSync(file),
                            type: /\.jpe?g$/i.test(file)
                                ? 'image/jpeg' : 'image/png'
                        }))
                    })
                    : 'kept';
            }
            console.log(`  ${locale} done in ${elapsed(localeSince)}: `
                + `texts, ${counts(sent)}`);
        }
        console.log('  contact and default language');
        await call(
            'PATCH', '/details', JSON.stringify(details(locales)), JSON_BODY
        );
        return true;
    });
    console.log(`Play listing of ${packageName} sent in `
        + `${elapsed(since)}. To see what Play has: `
        + 'node scripts/store/play-listing.mjs --check');
}

async function sendGraphics(locales) {
    const missing = locales.filter(locale => !graphic(locale).length);
    if (missing.length) {
        throw new Error(`No feature graphic here for ${missing.join(', ')}.`);
    }
    await withEdit(async (call, upload) => {
        for (const locale of locales) {
            const [file] = graphic(locale);
            await sendImages({
                call,
                upload,
                path: `/listings/${locale}/featureGraphic`,
                name: `${locale} ${KINDS.featureGraphic}`,
                files: [{
                    bytes: readFileSync(file),
                    type: /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png'
                }]
            });
        }
        return true;
    });
    console.log(`Feature graphics of ${packageName} sent: `
        + locales.join(', '));
}

async function check(locales) {
    await withEdit(async call => {
        const info = await call('GET', '/details');
        console.log(`${packageName} on Google Play`);
        console.log(`  default language ${info.defaultLanguage}, contact `
            + `${info.contactEmail ?? '(no e-mail)'}, `
            + `${info.contactWebsite ?? '(no website)'}`);

        const { listings = [] } = await call('GET', '/listings');
        for (const remote of listings) {
            const local = locales.includes(remote.language)
                ? listing(remote.language)
                : null;
            console.log(`  ${remote.language}: "${remote.title}"`);
            console.log(`    ${Object.entries(TEXTS).map(
                ([field, [name, max]]) =>
                    `${name} ${count(remote[field] ?? '')}/${max}`
                    + (local && local.texts[field] !== remote[field]
                        ? ' (differs from the file)' : '')
            ).join(', ')}`);
            const found = {};
            for (const kind of Object.keys(KINDS)) {
                const { images: list = [] } = await call(
                    'GET', `/listings/${remote.language}/${kind}`
                );
                const mine = local?.images[kind].length;
                found[kind] = list.length
                    + (mine && mine !== list.length ? ` (${mine} here)` : '');
            }
            console.log(`    ${counts(found)}`);
        }
        const absent = locales
            .filter(locale => !listings.some(l => l.language === locale));
        if (absent.length) {
            console.log(`  not on Play yet: ${absent.join(', ')}`);
        }

        const { tracks = [] } = await call('GET', '/tracks');
        console.log('  tracks');
        for (const { track, releases = [] } of tracks) {
            const builds = releases.map(release =>
                `${(release.versionCodes ?? []).join('+') || 'no build'} `
                + `${release.name ? `"${release.name}" ` : ''}`
                + `(${release.status}, notes in `
                + `${(release.releaseNotes ?? []).length} languages)`);
            console.log(`    ${track}: ${builds.join(', ') || 'no release'}`);
        }
        return false;
    });
}

function writeText(file, text) {
    if (has('--missing') && existsSync(file)) {
        return;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${text.trim()}\n`);
}

async function pullImages(call, locale) {
    const targets = {
        phoneScreenshots: ['android', images('android', locale)],
        tenInchScreenshots: [
            'androidtablet', images('androidtablet', locale)
        ],
        featureGraphic: ['feature-graphic', graphic(locale)]
    };
    const report = [];
    for (const [kind, [folder, mine]] of Object.entries(targets)) {
        const read = async name => (await call(
            'GET', `/listings/${locale}/${name}`
        )).images ?? [];
        const own = await read(kind);
        const remote = own.length || kind !== 'tenInchScreenshots'
            ? own
            : await read('sevenInchScreenshots');
        if (mine.length && !has('--images')) {
            report.push(`${KINDS[kind]} ${mine.length} here kept, `
                + `${remote.length} on Play`);
            continue;
        }
        const isGraphic = kind === 'featureGraphic';
        const saved = await saveImages(
            remote.map(({ url }) => `${url}=s0`),
            isGraphic
                ? join(SHOTS, folder)
                : mine.length ? dirname(mine[0]) : join(SHOTS, folder, locale),
            isGraphic ? locale : null
        );
        report.push(`${KINDS[kind]} ${saved.length}`);
    }
    return report.join(', ');
}

async function pull() {
    await withEdit(async call => {
        const { listings = [] } = await call('GET', '/listings');
        if (!listings.length) {
            throw new Error(`${packageName} has no listing on Play yet.`);
        }
        const { defaultLanguage, contactEmail, contactWebsite } =
            await call('GET', '/details');
        for (const remote of listings) {
            const dir = join(PLAY_LISTING, remote.language);
            for (const [field, [name]] of Object.entries(TEXTS)) {
                writeText(join(dir, `${name}.txt`), remote[field] ?? '');
            }
            console.log(`  ${remote.language}: "${remote.title}"\n    `
                + await pullImages(call, remote.language));
        }
        writeText(PLAY_DETAILS, JSON.stringify(
            { defaultLanguage, contactEmail, contactWebsite }, null, 4
        ));

        const { releases = [] } = await call('GET', '/tracks/production');
        const live = releases.find(r => r.releaseNotes?.length);
        const code = Math.max(...(live?.versionCodes ?? []).map(Number));
        const known = listings.map(l => l.language);
        const notes = live?.releaseNotes ?? [];
        const texts = known.flatMap(locale => {
            const from = matchLocale(notes.map(n => n.language), locale);
            const note = notes.find(n => n.language === from);
            return note ? [{ ...note, language: locale }] : [];
        });
        for (const { language: locale, text } of texts) {
            writeText(join(
                PLAY_LISTING, locale, 'changelogs', `${code}.txt`
            ), text);
        }
        console.log(texts.length
            ? `  notes of ${code}: ${texts.map(n => n.language).join(', ')}`
            : '  no release notes in production');
        return false;
    });
    console.log(has('--missing')
        ? `${here(PLAY_LISTING)}/ has what was missing, from Google Play.`
        : `${here(PLAY_LISTING)}/ is what Google Play has.`);
}

const track = value('--track') ?? android.track ?? 'internal';
const versionName = readJson(join(APP, 'app.json')).expo.version;

const isEmptyDraft = release => release.status === 'draft'
    && !release.versionCodes?.length && release.name === versionName;

const hasBuild = versionCode => release =>
    (release.versionCodes ?? []).includes(versionCode);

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

async function start(locales, versionCode) {
    const releaseNotes = notesOf(locales, versionCode, '--start');
    await withEdit(async call => {
        console.log(`  the ${track} track, with notes in `
            + `${releaseNotes.length} languages`);
        const { releases = [] } = await call('GET', `/tracks/${track}`);
        const sent = releases.find(hasBuild(versionCode));
        const draft = { name: versionName, status: 'draft', releaseNotes };
        await call('PUT', `/tracks/${track}`, JSON.stringify({
            track,
            releases: sent
                ? releases.map(release => release === sent
                    ? { ...sent, releaseNotes } : release)
                : [draft, ...releases.filter(r => !isEmptyDraft(r))]
        }), JSON_BODY);
        return true;
    });
    console.log(`${versionName} is on the ${track} track of Google Play, `
        + `with notes in ${releaseNotes.map(n => n.language).join(', ')}.`);
}

async function notes(locales, versionCode) {
    const releaseNotes = notesOf(locales, versionCode, '--notes');
    await withEdit(async call => {
        console.log(`  the ${track} track, with notes in `
            + `${releaseNotes.length} languages`);
        const current = await call('GET', `/tracks/${track}`);
        const release = (current.releases ?? []).find(
            hasBuild(versionCode)
        );
        if (!release) {
            throw new Error(`No release with versionCode ${versionCode} `
                + `on the ${track} track: upload the build first.`);
        }
        release.releaseNotes = releaseNotes;
        current.releases = current.releases.filter(r => !isEmptyDraft(r));
        await call(
            'PUT', `/tracks/${track}`, JSON.stringify(current), JSON_BODY
        );
        return true;
    });
    console.log(`Release notes of ${versionCode} on ${track}: `
        + releaseNotes.map(note => note.language).join(', '));
}

async function onPlay(versionCode) {
    await withEdit(async call => {
        const { tracks = [] } = await call('GET', '/tracks');
        const found = tracks.filter(({ releases = [] }) =>
            releases.some(hasBuild(versionCode)));
        const { bundles = [] } = found.length
            ? {} : await call('GET', '/bundles');
        const isUploaded = bundles.some(bundle =>
            String(bundle.versionCode) === versionCode);
        if (found.length || isUploaded) {
            console.log(`Google Play has versionCode ${versionCode}: `
                + (found.map(({ track: name }) => name).join(', ')
                    || 'uploaded, on no track'));
        } else {
            console.log(`Google Play does not have versionCode `
                + `${versionCode}`);
            process.exitCode = NOT_ON_PLAY;
        }
        return false;
    });
}

async function readyForProduction(call, versionCode) {
    const { tracks = [] } = await call('GET', '/tracks');
    const { bundles = [] } = await call('GET', '/bundles');
    const isThere = tracks.some(({ releases = [] }) =>
        releases.some(hasBuild(versionCode)))
        || bundles.some(b => String(b.versionCode) === versionCode);
    if (!isThere) {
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
    const mine = releases.find(hasBuild(versionCode));
    if (mine?.status === 'halted' && !has('--rollout')) {
        throw new Error(`The rollout of ${versionCode} was halted. To go on `
            + 'with it, say for how many: --rollout <percent>');
    }
    const isOut = mine?.status === 'completed'
        || (mine?.status === 'inProgress' && (!has('--rollout')
            || mine.userFraction === Number(value('--rollout')) / 100));
    return { releases, isOut };
}

async function ready(versionCode) {
    await withEdit(async call => {
        const { isOut } = await readyForProduction(call, versionCode);
        console.log(isOut
            ? `Production has versionCode ${versionCode}`
            : `versionCode ${versionCode} can go to production`);
        if (isOut) {
            process.exitCode = IN_PRODUCTION;
        }
        return false;
    });
}

async function toProduction(locales, versionCode) {
    const releaseNotes = notesOf(locales, versionCode, '--production');
    const percent = Number(value('--rollout') ?? 100);
    if (!(percent > 0 && percent <= 100)) {
        throw new Error('--rollout takes a number from 1 to 100.');
    }
    const isPartial = percent < 100;
    const isForReview = await withEdit(async call => {
        const { releases } = await readyForProduction(call, versionCode);
        const release = {
            name: versionName,
            versionCodes: [versionCode],
            releaseNotes,
            ...(isPartial
                ? { status: 'inProgress', userFraction: percent / 100 }
                : { status: 'completed' })
        };
        const others = isPartial
            ? releases.filter(r => r.status === 'completed'
                && !hasBuild(versionCode)(r))
            : [];
        console.log(`  production: ${versionCode} for ${percent}%, with notes `
            + `in ${releaseNotes.length} languages`);
        await call('PUT', '/tracks/production', JSON.stringify({
            track: 'production', releases: [release, ...others]
        }), JSON_BODY);
        return true;
    });
    if (!isForReview) {
        process.exitCode = NOT_FOR_REVIEW;
    }
}

async function main() {
    const locales = playLocales();
    if (!locales.length && !has('--pull')) {
        throw new Error(`No locale in ${here(PLAY_LISTING)}/`);
    }
    if (has('--dry')) {
        dry(locales);
        return;
    }
    if (!existsSync(keyFile)) {
        throw new Error(
            `No service account key at ${here(keyFile)} (eas.json → `
            + 'submit.production.android.serviceAccountKeyPath).\n\n'
            + 'Google Cloud → IAM → Service accounts → Keys → add a JSON '
            + 'key, save it there (it is git-ignored), and invite the '
            + 'account in Play Console → Users and permissions.'
        );
    }
    if (has('--pull')) {
        await pull();
    } else if (has('--check')) {
        await check(locales);
    } else if (has('--on-play')) {
        await onPlay(value('--on-play'));
    } else if (has('--graphic')) {
        await sendGraphics(locales);
    } else if (has('--ready')) {
        await ready(value('--ready'));
    } else if (has('--production')) {
        await toProduction(locales, value('--production'));
    } else if (has('--start')) {
        await start(locales, value('--start'));
    } else if (has('--notes')) {
        await notes(locales, value('--notes'));
    } else {
        await send(locales);
    }
}

main().catch(err => {
    console.error(err.message);
    process.exit(1);
});
