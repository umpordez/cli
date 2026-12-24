import {
    existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync,
    writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const APP_PATH = process.env.UMPORDEZ_APP || '{{MOBILE_DIR}}';
export const APP = join(REPO, APP_PATH);
export const STORE_CONFIG = join(APP, 'store.config.json');
export const PLAY_LISTING = join(APP, 'fastlane', 'metadata', 'android');
export const PLAY_DETAILS = join(PLAY_LISTING, 'details.json');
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

export function isStarter(text) {
    return /(?<!\p{Lu} )TODO(?! ?\p{Lu})/u.test(text);
}

export function count(text) {
    return [...text].length;
}

export function language(locale) {
    return locale.split('-')[0];
}

export function appLocales() {
    const dir = join(APP, 'src', 'i18n', 'locales');
    if (!existsSync(dir)) {
        return [];
    }
    const first = [join(dir, 'index.ts'), join(dir, '..', 'index.ts')]
        .filter(existsSync)
        .map(file => readFileSync(file, 'utf8')
            .match(/DEFAULT_LOCALE\b[^=]*= '([^']+)'/)?.[1])
        .find(Boolean);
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

export async function saveImages(urls, folder, only = null) {
    const files = await Promise.all(urls.map(async (url, i) => {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`${response.status} on the image ${url}`);
        }
        const isJpeg = /jpe?g/.test(response.headers.get('content-type'));
        const name = only ?? String(i + 1).padStart(2, '0');
        return {
            file: join(folder, `${name}.${isJpeg ? 'jpg' : 'png'}`),
            bytes: Buffer.from(await response.arrayBuffer())
        };
    }));
    if (!files.length) {
        return [];
    }
    if (!only && existsSync(folder)) {
        for (const name of readdirSync(folder)
            .filter(name => /\.(png|jpe?g)$/i.test(name))) {
            rmSync(join(folder, name));
        }
    }
    mkdirSync(folder, { recursive: true });
    for (const { file, bytes } of files) {
        writeFileSync(file, bytes);
    }
    return files.map(({ file }) => file);
}
