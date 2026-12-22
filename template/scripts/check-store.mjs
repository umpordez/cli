#!/usr/bin/env node
/*
 * check-store: checks the store listings before they go out.
 *
 * Reads {{PROJECT_SLUG}}'s store.config.json (App Store, sent by
 * `eas metadata:push`) and fastlane/metadata/android/<locale>/
 * (Google Play, sent by play-listing.mjs), both in
 * mobile/{{PROJECT_SLUG}}/, and checks:
 *
 * - every field against the store's length limit;
 * - App Store keywords: 100 characters and 100 bytes, no space next
 *   to a comma, none twice, none already in the name or subtitle
 *   (Apple indexes those anyway);
 * - URLs are https;
 * - every language of the app has a listing in both stores;
 * - `apple.version` is the app's version: without it the push sends
 *   an empty version and Apple refuses it;
 * - every screenshot the config lists is on disk (eas skips a missing
 *   one with a warning, and the set goes out short);
 * - Play title and short description carry no ranking, price or
 *   promo word ("best", "#1", "free"…), which Google's metadata
 *   policy rejects, and the title no emoji.
 *
 * Usage: node scripts/check-store.mjs     exits 1 on any error
 *        node scripts/check-store.mjs --help
 *
 * No dependency. Lengths count characters as the stores do (Unicode
 * code points), so "ê" is one character.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    APP, APP_PATH, PLAY_LISTING, STORE_CONFIG, appLocales, count,
    language, playLocales, readJson
} from './store/lib.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
    const self = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const doc = self.match(/\/\*([\s\S]*?)\*\//)?.[1] ?? '';
    console.log(doc.replace(/^ ?\* ?/gm, '').trim());
    process.exit(0);
}

const APPLE = {
    title: [2, 30],
    subtitle: [0, 30],
    promoText: [0, 170],
    description: [10, 4000],
    releaseNotes: [0, 4000],
    marketingUrl: [0, 255],
    supportUrl: [0, 255],
    privacyPolicyUrl: [0, 255]
};
const APPLE_KEYWORDS = 100;
const APPLE_SHOTS = 10;
const REVIEW_NOTES = 4000;

const PLAY = {
    'title.txt': [2, 30],
    'short_description.txt': [10, 80],
    'full_description.txt': [10, 4000]
};
const PLAY_CHANGELOG = 500;

// Google Play: no performance, ranking or price claims in the title or
// the short description. Matched as whole words, accents ignored.
const PLAY_BANNED = ['best', 'top', 'free', 'no ads', 'number one', '#1',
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
    if (value.includes('TODO')) {
        todos += 1;
    }
}

function words(s) {
    return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
        .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Every language of the app is in the store, under some country. */
function checkLanguages(store, locales) {
    for (const code of appLocales()) {
        if (!locales.some(l => language(l) === language(code))) {
            errors.push(`${store}: no listing in ${code}, a language of `
                + 'the app');
        }
    }
}

function checkKeywords(locale, l) {
    const kw = l.keywords ?? [];
    const joined = kw.join(',');
    check(`apple ${locale}.keywords`, joined, [1, APPLE_KEYWORDS]);
    const bytes = Buffer.byteLength(joined, 'utf8');
    if (bytes > APPLE_KEYWORDS) {
        // App Store Connect has refused accented lists over 100
        // bytes: stay under both limits.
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
        if (files.length > APPLE_SHOTS) {
            errors.push(`apple ${locale}.screenshots.${slot}: `
                + `${files.length} images, limit ${APPLE_SHOTS}`);
        }
        // Paths are relative to the app folder, where eas runs.
        const missing = files.filter(file => !existsSync(resolve(APP, file)));
        if (missing.length) {
            errors.push(`apple ${locale}.screenshots.${slot}: `
                + `${missing.length} of ${files.length} not on disk `
                + `(${missing[0]}). Make them with ./scripts/shots.sh, or `
                + 'run node scripts/store-screenshots.mjs to list only '
                + 'what exists');
        }
    }
}

function checkApple() {
    if (!existsSync(STORE_CONFIG)) {
        errors.push(`${APP_PATH}/store.config.json: missing`);
        return;
    }
    const { apple = {} } = readJson(STORE_CONFIG);
    const version = readJson(join(APP, 'app.json')).expo.version;
    if (apple.version !== version) {
        errors.push(`apple.version is ${apple.version ?? 'missing'}, the `
            + `app is ${version}: run ./scripts/bump-version.sh`);
    }
    const info = apple.info ?? {};
    checkLanguages('apple', Object.keys(info));
    for (const [locale, l] of Object.entries(info)) {
        for (const [field, limits] of Object.entries(APPLE)) {
            if (typeof l[field] !== 'string') {
                errors.push(`apple ${locale}.${field}: missing`);
                continue;
            }
            check(`apple ${locale}.${field}`, l[field], limits);
        }
        for (const field of ['marketingUrl', 'supportUrl',
            'privacyPolicyUrl']) {
            if (l[field] && !/^https:\/\//.test(l[field])) {
                errors.push(`apple ${locale}.${field}: must be https`);
            }
        }
        checkKeywords(locale, l);
        checkScreenshots(locale, l);
    }
    check('apple review.notes', apple.review?.notes ?? '',
        [2, REVIEW_NOTES]);
    const categories = apple.categories ?? [];
    if (!categories.length || categories.length > 2) {
        errors.push('apple categories: one primary and at most one more');
    }
    if (JSON.stringify([apple.copyright, categories, apple.review])
        .includes('TODO')) {
        todos += 1;
    }
}

function checkPlay() {
    const locales = playLocales();
    checkLanguages('play', locales);
    for (const locale of locales) {
        const dir = join(PLAY_LISTING, locale);
        const texts = {};
        for (const [name, limits] of Object.entries(PLAY)) {
            if (!existsSync(join(dir, name))) {
                errors.push(`play ${locale}/${name}: missing`);
                continue;
            }
            texts[name] = readFileSync(join(dir, name), 'utf8').trim();
            check(`play ${locale}/${name}`, texts[name], limits);
        }
        if (/\p{Extended_Pictographic}/u.test(texts['title.txt'] ?? '')) {
            errors.push(`play ${locale}/title.txt: no emoji in the title`);
        }
        for (const name of ['title.txt', 'short_description.txt']) {
            const raw = (texts[name] ?? '').toLowerCase();
            const text = ` ${words(raw).join(' ')} `;
            for (const term of PLAY_BANNED) {
                const hit = term.startsWith('#')
                    ? raw.includes(term)
                    : text.includes(` ${words(term).join(' ')} `);
                if (hit) {
                    errors.push(`play ${locale}/${name}: "${term}" is a `
                        + 'promo or ranking word, not allowed here');
                }
            }
        }
        const logs = join(dir, 'changelogs');
        for (const name of existsSync(logs) ? readdirSync(logs) : []) {
            check(`play ${locale}/changelogs/${name}`,
                readFileSync(join(logs, name), 'utf8').trim(),
                [1, PLAY_CHANGELOG]);
        }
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
        + './scripts/release-preflight.sh fails until they are written');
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
