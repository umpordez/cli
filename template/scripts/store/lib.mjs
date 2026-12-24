import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const APP_PATH = 'mobile/{{PROJECT_SLUG}}';
export const APP = join(REPO, APP_PATH);
export const STORE_CONFIG = join(APP, 'store.config.json');
export const PLAY_LISTING = join(APP, 'fastlane', 'metadata', 'android');
export const SHOTS = join(APP, 'screenshots', 'store');

export function readJson(file) {
    return JSON.parse(readFileSync(file, 'utf8'));
}

export function easEnv() {
    const { teamId, providerId } =
        readJson(join(APP, 'package.json')).appleAccount ?? {};
    return {
        ...(teamId ? { EXPO_APPLE_TEAM_ID: String(teamId) } : {}),
        ...(providerId
            ? { EXPO_APPLE_PROVIDER_ID: String(providerId) } : {}),
        ...process.env
    };
}

export function count(text) {
    return [...text].length;
}

export function language(locale) {
    return locale.split('-')[0];
}

export function appLocales() {
    const dir = join(APP, 'src', 'i18n', 'locales');
    const first = readFileSync(join(dir, 'index.ts'), 'utf8')
        .match(/DEFAULT_LOCALE = '([^']+)'/)?.[1];
    const codes = readdirSync(dir)
        .map(name => name.replace(/\.ts$/, ''))
        .filter(code => /^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code));
    return [first, ...codes.filter(code => code !== first)].filter(Boolean);
}

export function playLocales() {
    if (!existsSync(PLAY_LISTING)) {
        return [];
    }
    return readdirSync(PLAY_LISTING)
        .filter(name => statSync(join(PLAY_LISTING, name)).isDirectory())
        .sort();
}

export function matchLocale(names, locale) {
    return names.find(name => name === locale)
        ?? names.find(name => name === language(locale))
        ?? names.find(name => language(name) === language(locale))
        ?? null;
}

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
