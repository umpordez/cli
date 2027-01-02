#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
    APP, APP_PATH, PLAY_LISTING, STORE_CONFIG, appLocales, count,
    isStarter, language, playLocales, readJson
} from './lib.mjs';

const HELP = `check-store: checks the store listings before they go out.

Reads the app's store.config.json (App Store, sent by
\`eas metadata:push\`) and fastlane/metadata/android/<locale>/
(Google Play, sent by play-listing.mjs), both in
${APP_PATH}/, and checks:

- every field against the store's length limit;
- App Store keywords: 100 characters and 100 bytes, no space next
  to a comma, none twice, none already in the name or subtitle
  (Apple indexes those anyway);
- URLs are https;
- every language of the app has a listing in both stores (a warning:
  the store shows its default language to the others);
- \`apple.version\` is the app's version: without it the push sends
  an empty version and Apple refuses it;
- every screenshot the config lists is on disk (eas skips a missing
  one with a warning, and the set goes out short);
- \`apple.copyright\` is there: without it the push erases the one in
  App Store Connect. Keywords, promo text and review details that are
  not in the file stay there as they are: a warning;
- Play title carries no emoji and no ranking, price or promo word
  ("best", "#1", "free"…), which Google's metadata policy rejects.
  In the short description it is a warning: "durma melhor" is fine.

Usage: node scripts/store/check-store.mjs     exits 1 on any error
       node scripts/store/check-store.mjs --help

No dependency. Lengths count characters as the stores do (Unicode
code points), so "ê" is one character.`;

if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(HELP);
    process.exit(0);
}

const APPLE_LIMITS = {
    title: [2, 30],
    subtitle: [0, 30],
    promoText: [0, 170],
    description: [10, 4000],
    releaseNotes: [0, 4000],
    marketingUrl: [0, 255],
    supportUrl: [0, 255],
    privacyPolicyUrl: [0, 255]
};
const APPLE_OPTIONAL = ['subtitle', 'promoText', 'marketingUrl'];
const MAX_APPLE_KEYWORD_CHARS = 100;
const MAX_APPLE_SHOTS = 10;
const MAX_REVIEW_NOTE_CHARS = 4000;

const EAS_REFUSED_WORDS = /[\p{L}\p{N}]*beta[\p{L}\p{N}]*/giu;
const EAS_FIELDS = ['title', 'subtitle', 'description', 'keywords'];
const APPLE_REFUSED_CHARS = /[\u1f00-\u1fff]|\p{Emoji_Presentation}/gu;

const PLAY_LIMITS = {
    'title.txt': [2, 30],
    'short_description.txt': [10, 80],
    'full_description.txt': [10, 4000]
};
const MAX_PLAY_CHANGELOG_CHARS = 500;

const PLAY_BANNED_TERMS = ['best', 'top', 'free', 'no ads', 'number one', '#1',
    'melhor', 'gratis', 'sem anuncios', 'mejor', 'sin anuncios', 'new',
    'novo', 'nuevo'];

const errors = [];
const warnings = [];
const rows = [];
let todos = 0;

function check(where, value, [min, max]) {
    const n = count(value);
    rows.push({ where, n, max });
    if (n < min || n > max) {
        errors.push(`${where}: ${n} chars, limit ${min}-${max}`);
    }
    if (isStarter(value)) {
        todos += 1;
    }
}

function words(s) {
    return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
        .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function checkLanguages(store, locales) {
    for (const code of appLocales()) {
        if (!locales.some(l => language(l) === language(code))) {
            warnings.push(`${store}: no listing in ${code}, a language of `
                + 'the app');
        }
    }
}

function warnNotHere(field) {
    warnings.push(`apple ${field}: not in the file, so App Store Connect `
        + 'keeps what it has');
}

function checkKeywords(locale, l) {
    if (l.keywords === undefined) {
        warnNotHere(`${locale}.keywords`);
        return;
    }
    const kw = l.keywords;
    const joined = kw.join(',');
    check(`apple ${locale}.keywords`, joined, [1, MAX_APPLE_KEYWORD_CHARS]);
    const bytes = Buffer.byteLength(joined, 'utf8');
    if (bytes > MAX_APPLE_KEYWORD_CHARS) {
        errors.push(`apple ${locale}.keywords: ${bytes} bytes in `
            + 'UTF-8, limit 100');
    }
    if (/,\s|\s,/.test(joined) || kw.some(k => k !== k.trim())) {
        errors.push(`apple ${locale}.keywords: space next to a comma`);
    }
    if (kw.some(k => k.includes(','))) {
        errors.push(`apple ${locale}.keywords: a keyword has a comma`);
    }
    const seen = new Set();
    for (const k of kw.map(x => x.toLowerCase())) {
        if (seen.has(k)) {
            errors.push(`apple ${locale}.keywords: "${k}" twice`);
        }
        seen.add(k);
    }
    for (const k of seen) {
        if (seen.has(`${k}s`)) {
            warnings.push(`apple ${locale}.keywords: "${k}s" is the `
                + `plural of "${k}"; one of them is enough`);
        }
    }
    const named = new Set(words(`${l.title} ${l.subtitle}`));
    for (const k of kw) {
        if (words(k).every(w => named.has(w))) {
            warnings.push(`apple ${locale}.keywords: "${k}" is already `
                + 'in the name or subtitle');
        }
    }
}

function checkScreenshots(locale, l) {
    for (const [slot, files] of Object.entries(l.screenshots ?? {})) {
        if (files.length > MAX_APPLE_SHOTS) {
            errors.push(`apple ${locale}.screenshots.${slot}: `
                + `${files.length} images, limit ${MAX_APPLE_SHOTS}`);
        }
        const missing = files.filter(file => !existsSync(resolve(APP, file)));
        if (missing.length) {
            errors.push(`apple ${locale}.screenshots.${slot}: `
                + `${missing.length} of ${files.length} not on disk `
                + `(${missing[0]}). Make them with `
                + './scripts/shots/shots.sh, or '
                + 'run node scripts/store/store-screenshots.mjs to list only '
                + 'what exists');
        }
    }
}

function checkTexts(locale, l) {
    for (const [field, limits] of Object.entries(APPLE_LIMITS)) {
        const isMissing = typeof l[field] !== 'string';
        if (isMissing && APPLE_OPTIONAL.includes(field)) {
            warnNotHere(`${locale}.${field}`);
            continue;
        }
        if (isMissing) {
            errors.push(`apple ${locale}.${field}: missing`);
            continue;
        }
        check(`apple ${locale}.${field}`, l[field], limits);
        const refused = [...new Set(l[field].match(APPLE_REFUSED_CHARS))];
        if (refused.length) {
            errors.push(`apple ${locale}.${field}: App Store Connect `
                + `refuses ${refused.join(' ')}, write it without`);
        }
    }
}

function checkBeta(locale, l) {
    for (const field of EAS_FIELDS) {
        const found = new Set(
            [l[field] ?? ''].flat().join(' ').match(EAS_REFUSED_WORDS)
        );
        if (found.size) {
            errors.push(`apple ${locale}.${field}: eas refuses "beta", `
                + `inside a word too: ${[...found].join(', ')}`);
        }
    }
}

function checkUrls(locale, l) {
    for (const field of ['marketingUrl', 'supportUrl', 'privacyPolicyUrl']) {
        if (l[field] && !l[field].startsWith('https://')) {
            errors.push(`apple ${locale}.${field}: must be https`);
        }
    }
}

function checkReview(review) {
    if (!review) {
        warnNotHere('review');
        return;
    }
    for (const field of ['firstName', 'lastName', 'email', 'phone']) {
        if (!review[field]) {
            errors.push(`apple review.${field}: missing, eas refuses `
                + 'the review details without it');
        }
    }
    check('apple review.notes', review.notes ?? '', [2, MAX_REVIEW_NOTE_CHARS]);
}

function checkApple() {
    if (!existsSync(STORE_CONFIG)) {
        errors.push(`${APP_PATH}/store.config.json: missing`);
        return;
    }
    const { apple = {} } = readJson(STORE_CONFIG);
    const { version } = readJson(join(APP, 'app.json')).expo;
    if (apple.version !== version) {
        errors.push(`apple.version is ${apple.version ?? 'missing'}, the `
            + `app is ${version}: run ./scripts/app/bump-version.sh`);
    }
    const { info = {}, categories = [], copyright, review } = apple;
    checkLanguages('apple', Object.keys(info));
    for (const [locale, l] of Object.entries(info)) {
        checkTexts(locale, l);
        checkBeta(locale, l);
        checkUrls(locale, l);
        checkKeywords(locale, l);
        checkScreenshots(locale, l);
    }
    checkReview(review);
    if (!copyright) {
        errors.push('apple.copyright: missing, and the push would erase '
            + 'the one in App Store Connect');
    }
    if (!categories.length || categories.length > 2) {
        errors.push('apple categories: one primary and at most one more');
    }
    if (isStarter(JSON.stringify([copyright, categories, review]))) {
        todos += 1;
    }
}

function checkPromoWords(locale, name, text = '') {
    const raw = text.toLowerCase();
    const plain = ` ${words(raw).join(' ')} `;
    const found = PLAY_BANNED_TERMS.filter(term => term.startsWith('#')
        ? raw.includes(term)
        : plain.includes(` ${words(term).join(' ')} `));
    const target = name === 'title.txt' ? errors : warnings;
    target.push(...found.map(term => `play ${locale}/${name}: "${term}" is `
        + 'a promo or ranking word, not allowed as one'));
}

function readPlayTexts(locale) {
    const texts = {};
    for (const [name, limits] of Object.entries(PLAY_LIMITS)) {
        const file = join(PLAY_LISTING, locale, name);
        if (!existsSync(file)) {
            errors.push(`play ${locale}/${name}: missing`);
            continue;
        }
        texts[name] = readFileSync(file, 'utf8').trim();
        check(`play ${locale}/${name}`, texts[name], limits);
    }
    return texts;
}

function checkChangelogs(locale) {
    const logs = join(PLAY_LISTING, locale, 'changelogs');
    for (const name of existsSync(logs) ? readdirSync(logs) : []) {
        check(`play ${locale}/changelogs/${name}`,
            readFileSync(join(logs, name), 'utf8').trim(),
            [1, MAX_PLAY_CHANGELOG_CHARS]);
    }
}

function checkPlay() {
    const locales = playLocales();
    checkLanguages('play', locales);
    for (const locale of locales) {
        const texts = readPlayTexts(locale);
        if (/\p{Extended_Pictographic}/u.test(texts['title.txt'] ?? '')) {
            errors.push(`play ${locale}/title.txt: no emoji in the title`);
        }
        for (const name of ['title.txt', 'short_description.txt']) {
            checkPromoWords(locale, name, texts[name]);
        }
        checkChangelogs(locale);
    }
}

checkApple();
checkPlay();

for (const r of rows) {
    const flag = r.n > r.max ? ' <-- too long' : '';
    console.log(`${String(r.n).padStart(5)} / ${String(r.max).padEnd(4)} `
        + `${r.where}${flag}`);
}
if (todos) {
    warnings.push(`${todos} texts still say TODO: `
        + './scripts/release/release-preflight.sh fails until they are '
        + 'written');
}
for (const w of warnings) {
    console.log(`warning: ${w}`);
}
if (errors.length) {
    for (const e of errors) {
        console.error(`error: ${e}`);
    }
    process.exit(1);
}
console.log(`\nStore listings OK (${rows.length} fields checked).`);
