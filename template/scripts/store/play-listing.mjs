#!/usr/bin/env node

import {
    existsSync, mkdirSync, readFileSync, statSync, writeFileSync
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import {
    changePlay, keyFile, packageName, readPlay
} from './google.mjs';
import {
    APP, APP_PATH, PLAY_DETAILS, PLAY_LISTING, REPO, SHOTS, STORE_CONFIG,
    appLocales, count, elapsed, fileSize, has, imageType, images, language,
    matchLocale, playLocales, readJson, saveImages, valueOf
} from './lib.mjs';
import { sendImages } from './play-images.mjs';
import {
    sayIfOnPlay, sayIfReady, sendNotes, sendToProduction, startVersion
} from './play-tracks.mjs';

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

const VALUED = [
    '--start', '--notes', '--on-play', '--track', '--ready', '--production',
    '--rollout'
];
const FLAGS = [
    '--dry', '--check', '--pull', '--images', '--missing', '--graphic',
    ...VALUED
];
const args = process.argv.slice(2);
const strange = args.find((arg, i) => !FLAGS.includes(arg)
    && !VALUED.includes(args[i - 1]));
if (strange) {
    console.error(`Unknown argument: ${strange}. Nothing was sent.\n`
        + 'Try: node scripts/store/play-listing.mjs --help');
    process.exit(1);
}

const ICON = join(APP, 'assets', 'icon.png');
const ICON_SIZE = 512;
const MAX_PLAY_SHOTS = 8;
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
    const shots = preset => images(preset, locale).slice(0, MAX_PLAY_SHOTS);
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

function showPlan(locales) {
    const files = locales
        .flatMap(locale => Object.values(listing(locale).images).flat());
    const bytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
    console.log(`${packageName} in ${locales.join(', ')}: up to `
        + `${files.length} images, ${fileSize(bytes)}. They go one at a `
        + 'time, and a set that is the same on Play is skipped.');
}

async function sendListing(edit, locale, icon, video) {
    const since = Date.now();
    const { texts, images: files } = listing(locale);
    console.log(`  ${locale} texts`);
    await edit.send('PUT', `/listings/${locale}`, {
        language: locale, ...texts, video
    });
    const sent = {};
    for (const [kind, list] of Object.entries(files)) {
        sent[kind] = list.length
            ? await sendImages({
                edit,
                path: `/listings/${locale}/${kind}`,
                name: `${locale} ${KINDS[kind]}`,
                files: list.map(file => ({
                    bytes: file === ICON ? icon : readFileSync(file),
                    type: imageType(file)
                }))
            })
            : 'kept';
    }
    console.log(`  ${locale} done in ${elapsed(since)}: `
        + `texts, ${counts(sent)}`);
}

async function send(locales) {
    const since = Date.now();
    showPlan(locales);
    const icon = existsSync(ICON) ? await storeIcon() : null;
    await changePlay(async edit => {
        const { listings = [] } = await edit.get('/listings');
        for (const locale of locales) {
            const current = listings.find(l => l.language === locale);
            await sendListing(edit, locale, icon, current?.video);
        }
        console.log('  contact and default language');
        await edit.send('PATCH', '/details', details(locales));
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
    await changePlay(async edit => {
        for (const locale of locales) {
            const [file] = graphic(locale);
            await sendImages({
                edit,
                path: `/listings/${locale}/featureGraphic`,
                name: `${locale} ${KINDS.featureGraphic}`,
                files: [{ bytes: readFileSync(file), type: imageType(file) }]
            });
        }
    });
    console.log(`Feature graphics of ${packageName} sent: `
        + locales.join(', '));
}

async function checkListing(edit, remote, local) {
    console.log(`  ${remote.language}: "${remote.title}"`);
    console.log(`    ${Object.entries(TEXTS).map(([field, [name, max]]) =>
        `${name} ${count(remote[field] ?? '')}/${max}`
        + (local && local.texts[field] !== remote[field]
            ? ' (differs from the file)' : '')
    ).join(', ')}`);
    const found = {};
    for (const kind of Object.keys(KINDS)) {
        const { images: list = [] } = await edit.get(
            `/listings/${remote.language}/${kind}`
        );
        const mine = local?.images[kind].length;
        found[kind] = list.length
            + (mine && mine !== list.length ? ` (${mine} here)` : '');
    }
    console.log(`    ${counts(found)}`);
}

function sayTrack({ track, releases = [] }) {
    const builds = releases.map(release =>
        `${(release.versionCodes ?? []).join('+') || 'no build'} `
        + `${release.name ? `"${release.name}" ` : ''}`
        + `(${release.status}, notes in `
        + `${(release.releaseNotes ?? []).length} languages)`);
    console.log(`    ${track}: ${builds.join(', ') || 'no release'}`);
}

async function check(locales) {
    await readPlay(async edit => {
        const info = await edit.get('/details');
        console.log(`${packageName} on Google Play`);
        console.log(`  default language ${info.defaultLanguage}, contact `
            + `${info.contactEmail ?? '(no e-mail)'}, `
            + `${info.contactWebsite ?? '(no website)'}`);

        const { listings = [] } = await edit.get('/listings');
        for (const remote of listings) {
            await checkListing(edit, remote, locales.includes(remote.language)
                ? listing(remote.language)
                : null);
        }
        const absent = locales
            .filter(locale => !listings.some(l => l.language === locale));
        if (absent.length) {
            console.log(`  not on Play yet: ${absent.join(', ')}`);
        }

        const { tracks = [] } = await edit.get('/tracks');
        console.log('  tracks');
        for (const track of tracks) {
            sayTrack(track);
        }
    });
}

function writeText(file, text) {
    if (has('--missing') && existsSync(file)) {
        return;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${text.trim()}\n`);
}

async function remoteImages(edit, locale, kind) {
    const { images: own = [] } = await edit.get(
        `/listings/${locale}/${kind}`
    );
    return own.length || kind !== 'tenInchScreenshots'
        ? own
        : remoteImages(edit, locale, 'sevenInchScreenshots');
}

async function pullImages(edit, locale) {
    const targets = {
        phoneScreenshots: ['android', images('android', locale)],
        tenInchScreenshots: [
            'androidtablet', images('androidtablet', locale)
        ],
        featureGraphic: ['feature-graphic', graphic(locale)]
    };
    const report = [];
    for (const [kind, [folder, mine]] of Object.entries(targets)) {
        const remote = await remoteImages(edit, locale, kind);
        if (mine.length && !has('--images')) {
            report.push(`${KINDS[kind]} ${mine.length} here kept, `
                + `${remote.length} on Play`);
            continue;
        }
        const urls = remote.map(({ url }) => `${url}=s0`);
        const saved = kind === 'featureGraphic'
            ? await saveImages(urls, join(SHOTS, folder), locale)
            : await saveImages(urls, mine.length
                ? dirname(mine[0])
                : join(SHOTS, folder, locale));
        report.push(`${KINDS[kind]} ${saved.length}`);
    }
    return report.join(', ');
}

async function pullNotes(edit, locales) {
    const { releases = [] } = await edit.get('/tracks/production');
    const live = releases.find(r => r.releaseNotes?.length);
    const code = Math.max(...(live?.versionCodes ?? []).map(Number));
    const notes = live?.releaseNotes ?? [];
    const pulled = [];
    for (const locale of locales) {
        const from = matchLocale(notes.map(n => n.language), locale);
        const note = notes.find(n => n.language === from);
        if (!note) {
            continue;
        }
        writeText(join(
            PLAY_LISTING, locale, 'changelogs', `${code}.txt`
        ), note.text);
        pulled.push(locale);
    }
    console.log(pulled.length
        ? `  notes of ${code}: ${pulled.join(', ')}`
        : '  no release notes in production');
}

async function pull() {
    await readPlay(async edit => {
        const { listings = [] } = await edit.get('/listings');
        if (!listings.length) {
            throw new Error(`${packageName} has no listing on Play yet.`);
        }
        const { defaultLanguage, contactEmail, contactWebsite } =
            await edit.get('/details');
        for (const remote of listings) {
            const dir = join(PLAY_LISTING, remote.language);
            for (const [field, [name]] of Object.entries(TEXTS)) {
                writeText(join(dir, `${name}.txt`), remote[field] ?? '');
            }
            console.log(`  ${remote.language}: "${remote.title}"\n    `
                + await pullImages(edit, remote.language));
        }
        writeText(PLAY_DETAILS, JSON.stringify(
            { defaultLanguage, contactEmail, contactWebsite }, null, 4
        ));
        await pullNotes(edit, listings.map(l => l.language));
    });
    console.log(has('--missing')
        ? `${here(PLAY_LISTING)}/ has what was missing, from Google Play.`
        : `${here(PLAY_LISTING)}/ is what Google Play has.`);
}

function checkKey() {
    if (!existsSync(keyFile)) {
        throw new Error(
            `No service account key at ${here(keyFile)} (eas.json → `
            + 'submit.production.android.serviceAccountKeyPath).\n\n'
            + 'Google Cloud → IAM → Service accounts → Keys → add a JSON '
            + 'key, save it there (it is git-ignored), and invite the '
            + 'account in Play Console → Users and permissions.'
        );
    }
}

const COMMANDS = {
    '--pull': pull,
    '--check': check,
    '--on-play': (_, code) => sayIfOnPlay(code),
    '--graphic': sendGraphics,
    '--ready': (_, code) => sayIfReady(code),
    '--production': sendToProduction,
    '--start': startVersion,
    '--notes': sendNotes
};

async function main() {
    const locales = playLocales();
    if (!locales.length && !has('--pull')) {
        throw new Error(`No locale in ${here(PLAY_LISTING)}/`);
    }
    if (has('--dry')) {
        dry(locales);
        return;
    }
    checkKey();
    const flag = Object.keys(COMMANDS).find(has);
    await (COMMANDS[flag] ?? send)(locales, valueOf(flag));
}

main().catch(err => {
    console.error(err.message);
    process.exit(1);
});
