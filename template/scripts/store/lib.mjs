/**
 * Shared by the store scripts (check-store.mjs, store-screenshots.mjs,
 * play-listing.mjs): where the listing is, and which folder of images
 * belongs to a store locale. No dependency.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const APP_PATH = 'mobile/{{PROJECT_SLUG}}';
export const APP = join(REPO, APP_PATH);
/** App Store: what `eas metadata:push` sends. */
export const STORE_CONFIG = join(APP, 'store.config.json');
/** Google Play: one folder per locale, what play-listing.mjs sends. */
export const PLAY_LISTING = join(APP, 'fastlane', 'metadata', 'android');
/** Upload-ready images: <preset>/<language>/, made by shots.sh. */
export const SHOTS = join(APP, 'screenshots', 'store');

export function readJson(file) {
    return JSON.parse(readFileSync(file, 'utf8'));
}

/** Characters as the stores count them: "ê" is one. */
export function count(text) {
    return [...text].length;
}

/** 'es-419' → 'es' */
export function language(locale) {
    return locale.split('-')[0];
}

/**
 * The app's languages, the default first: src/i18n/locales/<code>.ts,
 * or a <code>/ folder when the texts are split by feature.
 */
export function appLocales() {
    const dir = join(APP, 'src', 'i18n', 'locales');
    const first = readFileSync(join(dir, 'index.ts'), 'utf8')
        .match(/DEFAULT_LOCALE = '([^']+)'/)?.[1];
    const codes = readdirSync(dir)
        .map(name => name.replace(/\.ts$/, ''))
        .filter(code => /^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code));
    return [first, ...codes.filter(code => code !== first)].filter(Boolean);
}

/** Folders of the Play listing: 'pt-BR', 'en-US', 'es-419'… */
export function playLocales() {
    if (!existsSync(PLAY_LISTING)) {
        return [];
    }
    return readdirSync(PLAY_LISTING)
        .filter(name => statSync(join(PLAY_LISTING, name)).isDirectory())
        .sort();
}

/**
 * Of `names`, the one a store locale uses: its own, else its
 * language's ('en-US' → 'en'), else one of the same language. The
 * stores split a language by country and the app doesn't.
 */
export function matchLocale(names, locale) {
    return names.find(name => name === locale)
        ?? names.find(name => name === language(locale))
        ?? names.find(name => language(name) === language(locale))
        ?? null;
}

/** The images of a set for a store locale, in order: [] when none. */
export function images(preset, locale) {
    const base = join(SHOTS, preset);
    const folder = existsSync(base)
        ? matchLocale(readdirSync(base), locale)
        : null;
    if (!folder || !statSync(join(base, folder)).isDirectory()) {
        return [];
    }
    return readdirSync(join(base, folder))
        .filter(name => /\.(png|jpe?g)$/i.test(name))
        .sort()
        .map(name => join(base, folder, name));
}
