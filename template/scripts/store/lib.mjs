import {
    existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync,
    writeFileSync
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const APP_PATH = process.env.UMPORDEZ_APP || '{{MOBILE_DIR}}';
export const APP = join(REPO, APP_PATH);
export const STORE_CONFIG = join(APP, 'store.config.json');
export const PLAY_LISTING = join(APP, 'fastlane', 'metadata', 'android');
export const PLAY_DETAILS = join(PLAY_LISTING, 'details.json');
export const SHOTS = join(APP, 'screenshots', 'store');
const HEARTBEAT_INTERVAL = 10 * 1000;
const DOWNLOAD_SECONDS = 120;

export function has(flag) {
    return process.argv.includes(flag, 2);
}

export function valueOf(flag) {
    return has(flag)
        ? process.argv[process.argv.indexOf(flag, 2) + 1]
        : undefined;
}

export function readJson(file) {
    return JSON.parse(readFileSync(file, 'utf8'));
}

const isFilled = ({ file, id }) => Boolean(file || id);

function keyIn(env, folder) {
    return {
        file: env.EXPO_ASC_API_KEY_PATH
            && resolve(folder, env.EXPO_ASC_API_KEY_PATH),
        id: env.EXPO_ASC_KEY_ID,
        issuer: env.EXPO_ASC_ISSUER_ID
    };
}

function keyInEnvFiles() {
    return [APP, join(REPO, 'server'), REPO]
        .filter(folder => existsSync(join(folder, '.env')))
        .map(folder => keyIn(
            parseEnv(readFileSync(join(folder, '.env'), 'utf8')), folder
        ))
        .find(isFilled) ?? null;
}

function keyInEasJson() {
    const file = join(APP, 'eas.json');
    const ios = existsSync(file)
        ? readJson(file).submit?.production?.ios ?? {} : {};
    return {
        file: ios.ascApiKeyPath && resolve(APP, ios.ascApiKeyPath),
        id: ios.ascApiKeyId,
        issuer: ios.ascApiKeyIssuerId
    };
}

export function appleKey() {
    return [keyInEasJson(), keyInEnvFiles(), keyIn(process.env, '.')]
        .find(key => key && isFilled(key)) ?? null;
}

function keyForEas() {
    const key = keyInEnvFiles();
    return key?.file && key.id
        ? {
            EXPO_ASC_API_KEY_PATH: key.file,
            EXPO_ASC_KEY_ID: key.id,
            EXPO_ASC_ISSUER_ID: key.issuer ?? ''
        }
        : {};
}

export function easEnv() {
    const { teamId, providerId } =
        readJson(join(APP, 'package.json')).appleAccount ?? {};
    return {
        ...(teamId ? { EXPO_APPLE_TEAM_ID: String(teamId) } : {}),
        ...(providerId
            ? { EXPO_APPLE_PROVIDER_ID: String(providerId) } : {}),
        ...process.env,
        ...keyForEas()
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

export const isImage = file => /\.(png|jpe?g)$/i.test(file);

export const imageType = file =>
    file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

export async function confirm(question) {
    if (!process.stdin.isTTY) {
        throw new Error('No terminal to ask in: run it again with --yes. '
            + 'Nothing was sent.');
    }
    const ask = createInterface({
        input: process.stdin, output: process.stdout
    });
    const answer = await ask.question(`\n${question} [y/N] `);
    ask.close();
    return ['y', 's'].includes(answer.trim().charAt(0).toLowerCase());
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
        .filter(isImage)
        .sort()
        .map(name => join(base, folder, name));
}

export function fileSize(bytes) {
    return bytes < 1000 * 1000
        ? `${Math.ceil(bytes / 1000)} KB`
        : `${(bytes / 1000 / 1000).toFixed(1)} MB`;
}

export function elapsed(since) {
    const seconds = Math.round((Date.now() - since) / 1000);
    return seconds < 60
        ? `${seconds} s`
        : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

export async function whileWaiting(who, work) {
    const since = Date.now();
    const beat = setInterval(() => {
        console.log(`    still waiting for ${who}, ${elapsed(since)}`);
    }, HEARTBEAT_INTERVAL);
    try {
        return await work();
    } finally {
        clearInterval(beat);
    }
}

export async function answerTo(url, options, seconds, read = 'text') {
    try {
        const response = await fetch(url, {
            ...options, signal: AbortSignal.timeout(seconds * 1000)
        });
        return {
            isOk: response.ok,
            status: response.status,
            type: response.headers.get('content-type'),
            body: await response[read]()
        };
    } catch (err) {
        return {
            isOk: false,
            status: null,
            body: err.name === 'TimeoutError'
                ? `nothing in ${seconds} s`
                : `${err.message} ${err.cause?.message ?? ''}`.trim()
        };
    }
}

async function download(url) {
    const { isOk, status, type, body } = await answerTo(
        url, {}, DOWNLOAD_SECONDS, 'arrayBuffer'
    );
    if (!isOk) {
        throw new Error(`${status ?? body} on the image ${url}`);
    }
    return { isJpeg: /jpe?g/.test(type), bytes: Buffer.from(body) };
}

export async function saveImages(urls, folder, only = null) {
    if (!urls.length) {
        return [];
    }
    console.log(`  downloading ${urls.length} `
        + `${urls.length === 1 ? 'image' : 'images'} for ${basename(folder)}`);
    const found = await whileWaiting(
        'the images', () => Promise.all(urls.map(download))
    );
    const files = found.map(({ isJpeg, bytes }, i) => {
        const name = only ?? String(i + 1).padStart(2, '0');
        return {
            file: join(folder, `${name}.${isJpeg ? 'jpg' : 'png'}`), bytes
        };
    });
    if (!only && existsSync(folder)) {
        for (const name of readdirSync(folder).filter(isImage)) {
            rmSync(join(folder, name));
        }
    }
    mkdirSync(folder, { recursive: true });
    for (const { file, bytes } of files) {
        writeFileSync(file, bytes);
    }
    return files.map(({ file }) => file);
}
