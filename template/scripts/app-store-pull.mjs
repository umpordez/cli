#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    APP, APP_PATH, SHOTS, STORE_CONFIG, easEnv, images, language, readJson,
    saveImages, whileWaiting
} from './store/lib.mjs';

const HELP = `app-store-pull: writes what the App Store has now over
${APP_PATH}/store.config.json. Sends nothing.

  node scripts/app-store-pull.mjs            with eas metadata:pull when it
                                             can log in, else as --public
  node scripts/app-store-pull.mjs --public   from the public page
  node scripts/app-store-pull.mjs --images   also over the screenshots here
  node scripts/app-store-pull.mjs --missing  only what the file does not
                                             have: your texts stay
  node scripts/app-store-pull.mjs --locales pt-BR,en-US
                                             only these, for --public

eas can log in from a terminal, or with an App Store Connect API key
(EXPO_ASC_API_KEY_PATH, EXPO_ASC_KEY_ID and EXPO_ASC_ISSUER_ID, or
ascApiKeyPath and the others in eas.json).

The public page has the name, subtitle, description, What's New, links,
screenshots, categories and copyright. It does not have the keywords, the promo text or the
review details: those stay as they are in the file, and what is missing
is listed at the end.`;

const STOREFRONTS = {
    'pt-BR': ['br', 'pt_br'],
    'en-US': ['us', 'en_us'],
    'es-MX': ['mx', 'es_mx'],
    'es-ES': ['es', 'es_es'],
    'de-DE': ['de', 'de_de'],
    'fr-FR': ['fr', 'fr_fr'],
    'nl-NL': ['nl', 'nl_nl'],
    it: ['it', 'it_it']
};
const LINKS = {
    safari: 'marketingUrl',
    'questionmark.circle': 'supportUrl',
    'hand.raised.fill': 'privacyPolicyUrl',
    'hand.raised': 'privacyPolicyUrl'
};
const SCREENS = [
    {
        slot: 'APP_IPHONE_67', preset: 'iphone69', older: 'iphone',
        widths: [1320, 1290, 1260]
    },
    { slot: 'APP_IPHONE_65', preset: 'iphone65', widths: [1284, 1242] },
    { slot: 'APP_IPAD_PRO_3GEN_129', preset: 'ipad', widths: [2064, 2048] }
];
const BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
    + 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const CATEGORIES = {
    6000: 'BUSINESS', 6001: 'WEATHER', 6002: 'UTILITIES', 6003: 'TRAVEL',
    6004: 'SPORTS', 6005: 'SOCIAL_NETWORKING', 6006: 'REFERENCE',
    6007: 'PRODUCTIVITY', 6008: 'PHOTO_AND_VIDEO', 6009: 'NEWS',
    6010: 'NAVIGATION', 6011: 'MUSIC', 6012: 'LIFESTYLE',
    6013: 'HEALTH_AND_FITNESS', 6015: 'FINANCE', 6016: 'ENTERTAINMENT',
    6017: 'EDUCATION', 6018: 'BOOKS', 6020: 'MEDICAL',
    6021: 'MAGAZINES_AND_NEWSPAPERS', 6023: 'FOOD_AND_DRINK',
    6024: 'SHOPPING', 6026: 'DEVELOPER_TOOLS', 6027: 'GRAPHICS_AND_DESIGN'
};
const RETRY_WAITS = [2000, 5000, 10000];
const NOT_PUBLIC = ['keywords', 'promoText'];

const args = process.argv.slice(2);
const has = flag => args.includes(flag);
const { expo } = readJson(join(APP, 'app.json'));

function keepMine(pulled, mine) {
    const isObject = value => typeof value === 'object' && value !== null
        && !Array.isArray(value);
    if (!isObject(pulled) || !isObject(mine)) {
        return mine ?? pulled;
    }
    const keys = new Set([...Object.keys(pulled), ...Object.keys(mine)]);
    return Object.fromEntries([...keys]
        .map(key => [key, keepMine(pulled[key], mine[key])]));
}

function saveConfig(config, before) {
    if (has('--missing') && before) {
        config.apple = keepMine(config.apple, before.apple);
    }
    config.apple.version = expo.version;
    writeFileSync(STORE_CONFIG, `${JSON.stringify(config, null, 4)}\n`);
}

function canLogIn() {
    const { ascApiKeyPath } =
        readJson(join(APP, 'eas.json')).submit?.production?.ios ?? {};
    return Boolean(process.stdin.isTTY || ascApiKeyPath
        || process.env.EXPO_ASC_API_KEY_PATH);
}

function pullWithEas() {
    const before = existsSync(STORE_CONFIG) ? readJson(STORE_CONFIG) : null;
    const flags = process.stdin.isTTY ? [] : ['--non-interactive'];
    const { status, error } = spawnSync(
        'eas', ['metadata:pull', ...flags],
        { cwd: APP, env: easEnv(), stdio: 'inherit' }
    );
    if (error || status !== 0) {
        throw new Error('eas metadata:pull failed'
            + `${error ? `: ${error.message}` : ''}. Without a login: `
            + 'umpordez store-listing --pull --ios --missing --public');
    }
    const config = readJson(STORE_CONFIG);
    config.apple.review ??= before?.apple?.review;
    for (const [locale, info] of Object.entries(config.apple.info ?? {})) {
        const mine = before?.apple?.info?.[locale]?.screenshots;
        if (mine && !has('--images')) {
            info.screenshots = mine;
        }
    }
    saveConfig(config, before);
}

async function get(url, waits = RETRY_WAITS) {
    const response = await fetch(url, {
        headers: { 'User-Agent': BROWSER },
        signal: AbortSignal.timeout(30000)
    });
    const isBusy = response.status === 429 || response.status >= 500;
    if (isBusy && waits.length) {
        console.log(`  ${new URL(url).host}: ${response.status}, trying `
            + `again in ${waits[0] / 1000} s`);
        await sleep(waits[0]);
        return get(url, waits.slice(1));
    }
    if (!response.ok) {
        throw new Error(`${response.status} on ${url}`);
    }
    return response.text();
}

function linksOf(html) {
    const data = /id="serialized-server-data"[^>]*>([^]*?)<\/script>/
        .exec(html)?.[1];
    const links = {};
    const visit = value => {
        if (typeof value !== 'object' || value === null) {
            return;
        }
        const field = LINKS[value.systemImageName];
        if (value.$kind === 'ProductPageLink' && field) {
            links[field] ??= value.clickAction?.url;
        }
        Object.values(value).forEach(visit);
    };
    visit(JSON.parse(data ?? '{}'));
    return links;
}

function plainText(html) {
    return html.replaceAll('&lt;', '<').replaceAll('&gt;', '>')
        .replaceAll('&quot;', '"').replaceAll('&#39;', '\'')
        .replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&').trim();
}

function subtitleOf(html) {
    const header = html.slice(html.indexOf('<h1'));
    const found = /<(h2|p)[^>]*class="[^"]*subtitle[^"]*"[^>]*>([^<]*)</
        .exec(header.slice(0, 3000));
    return plainText(found?.[2] ?? '');
}

function copyrightOf(html) {
    const found = /<dt[^>]*>Copyright<\/dt>\s*<dd[^>]*>([^<]+)</.exec(html);
    return plainText(found?.[1] ?? '').replace(/^©\s*/, '');
}

function categoriesOf({ primaryGenreId, genreIds }) {
    return [...new Set([String(primaryGenreId), ...genreIds])]
        .map(id => CATEGORIES[id]).filter(Boolean).slice(0, 2);
}

async function readPage(locale) {
    const [country, lang] = STOREFRONTS[locale];
    const { results: [app] } = JSON.parse(await get(
        `https://itunes.apple.com/lookup?bundleId=${expo.ios.bundleIdentifier}`
        + `&country=${country}&lang=${lang}&t=${Date.now()}`
    ));
    if (!app) {
        return null;
    }
    const html = await get(
        `https://apps.apple.com/${country}/app/id${app.trackId}?l=${locale}`
    );
    return {
        locale,
        version: app.version,
        copyright: copyrightOf(html),
        categories: categoriesOf(app),
        shots: [...app.screenshotUrls, ...app.ipadScreenshotUrls],
        info: {
            title: app.trackName,
            subtitle: subtitleOf(html),
            description: app.description,
            releaseNotes: app.releaseNotes ?? '',
            ...linksOf(html)
        }
    };
}

function onlyTranslated(pages, known) {
    const seen = new Set();
    const isOther = locale => !known.includes(locale)
        && known.some(code => language(code) === language(locale));
    return pages.filter(Boolean).filter(({ info, locale }) => {
        if (isOther(locale)) {
            return false;
        }
        const isNew = !seen.has(info.description);
        seen.add(info.description);
        return isNew;
    });
}

function widthOf(file) {
    const { stdout } = spawnSync(
        'sips', ['-g', 'pixelWidth', file], { encoding: 'utf8' }
    );
    return Number(/pixelWidth: (\d+)/.exec(stdout ?? '')?.[1]);
}

async function pullScreenshots({ locale, shots }) {
    const local = SCREENS.map(screen => ({
        ...screen,
        files: [screen.preset, screen.older ?? screen.preset]
            .map(preset => images(preset, locale))
            .find(files => files.length) ?? []
    })).filter(({ files }) => files.length);
    const isKept = local.length > 0 && !has('--images');
    const found = isKept ? local : await downloadScreens(locale, shots);
    const listed = found
        .filter(({ slot }) => slot !== 'APP_IPHONE_65'
            || !found.some(screen => screen.slot === 'APP_IPHONE_67'));
    return {
        isKept,
        screenshots: Object.fromEntries(listed.map(({ slot, files }) => [
            slot, files.map(file => relative(APP, file).split(sep).join('/'))
        ]))
    };
}

async function downloadScreens(locale, shots) {
    const temp = mkdtempSync(join(tmpdir(), 'app-store-pull-'));
    const urls = shots.map(url =>
        url.replace(/\/[^/]+$/, '/9999x9999bb.png'));
    const files = await saveImages(urls, temp);
    const screens = SCREENS.map(screen => ({
        ...screen,
        urls: urls.filter((_, i) => screen.widths.includes(widthOf(files[i])))
    })).filter(screen => screen.urls.length);
    const out = [];
    for (const { slot, preset, urls: wanted } of screens) {
        out.push({
            slot, files: await saveImages(wanted, join(SHOTS, preset, locale))
        });
    }
    return out;
}

function wantedLocales() {
    const given = has('--locales')
        ? (args[args.indexOf('--locales') + 1] ?? '').split(',')
        : Object.keys(STOREFRONTS);
    const strange = given.find(locale => !STOREFRONTS[locale]);
    if (strange !== undefined) {
        throw new Error(`--locales takes ${Object.keys(STOREFRONTS)}`);
    }
    return given;
}

async function pullFromPage() {
    const locales = wantedLocales();
    console.log(`  reading the public page in ${locales.length} languages`);
    const answers = await whileWaiting(
        'Apple', () => Promise.allSettled(locales.map(readPage))
    );
    const failed = answers.filter(({ reason }) => reason);
    if (failed.length === locales.length) {
        throw failed[0].reason;
    }
    answers.forEach(({ reason }, i) => {
        if (reason) {
            console.log(`  ${locales[i]}: not looked at, ${reason.message}. `
                + 'If the app has it, pull again later.');
        }
    });
    const read = answers.map(({ value }) => value);
    if (!read.some(Boolean)) {
        throw new Error(`${expo.ios.bundleIdentifier} is not on the App `
            + 'Store.');
    }
    const file = existsSync(STORE_CONFIG) ? readJson(STORE_CONFIG) : null;
    const config = structuredClone(file)
        ?? { configVersion: 0, apple: {} };
    const before = config.apple.info ?? {};
    const pages = has('--locales')
        ? read.filter(Boolean)
        : onlyTranslated(read, Object.keys(before));
    config.apple.info = { ...before };
    const missing = [];
    for (const page of pages) {
        const { screenshots, isKept } = await pullScreenshots(page);
        const info = { ...before[page.locale], ...page.info, screenshots };
        config.apple.info[page.locale] = info;
        missing.push(...NOT_PUBLIC.filter(field => !info[field]?.length)
            .map(field => `${page.locale}.${field}`));
        console.log(`  ${page.locale}: "${info.title}" ${page.version}, `
            + `screenshots ${isKept ? 'here kept' : 'pulled'}: `
            + (Object.entries(screenshots).map(([slot, files]) =>
                `${slot} ${files.length}`).join(', ') || 'none'));
    }
    const { copyright, categories } = pages[0];
    config.apple.copyright = copyright || config.apple.copyright;
    if (categories.length && !config.apple.categories?.length) {
        config.apple.categories = categories;
    }
    saveConfig(config, file);
    if (!before['es-MX'] && config.apple.info['es-MX']
        && !has('--locales')) {
        console.log('  es-MX is a guess: the page does not say es-MX or '
            + 'es-ES. The other one:\n  node scripts/app-store-pull.mjs '
            + '--public --locales pt-BR,es-ES...');
    }
    if (missing.length) {
        console.log(`  not on the public page: ${missing.join(', ')}\n  `
            + 'A push leaves them as the App Store has them. In a '
            + 'terminal, with your Apple login, they come too:\n  '
            + 'umpordez store-listing --pull --ios --missing');
    }
}

async function main() {
    if (has('--help') || has('-h')) {
        console.log(HELP);
        return;
    }
    const strange = args.find((arg, i) =>
        !['--public', '--images', '--missing', '--locales'].includes(arg)
        && args[i - 1] !== '--locales');
    if (strange) {
        throw new Error(`Unknown argument: ${strange}. See --help.`);
    }
    if (canLogIn() && !has('--public')) {
        pullWithEas();
    } else {
        await pullFromPage();
    }
    console.log(`${relative(process.cwd(), STORE_CONFIG)} `
        + (has('--missing') ? 'has what was missing, from the App Store.'
            : 'is what the App Store has.'));
}

main().catch(err => {
    console.error(err.message);
    process.exit(1);
});
