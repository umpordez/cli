import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const APP_PATH = process.env.UMPORDEZ_APP || '{{MOBILE_DIR}}';
export const APP = join(REPO, APP_PATH);
export const SHOTS = join(APP, 'screenshots');

const require = createRequire(join(APP, 'package.json'));

function loadResvg() {
    try {
        return require('@resvg/resvg-js').Resvg;
    } catch (err) {
        console.error('[shots] @resvg/resvg-js is missing:', err.message);
        console.error(`  cd ${APP_PATH} && npm i -D @resvg/resvg-js`);
        process.exit(1);
    }
}

export const Resvg = loadResvg();

export const RAW = {
    phone: 'raw',
    tablet: 'raw-tablet',
    androidphone: 'raw-android',
    androidtablet: 'raw-androidtablet'
};

const IPHONE_69 = [[1320, 2868], [1290, 2796], [1260, 2736]];

export const PRESETS = {
    iphone69: {
        source: 'phone', w: 1320, h: 2868, max: 10, store: 'App Store',
        slot: 'iPhone 6.9" (required)', sizes: IPHONE_69
    },
    iphone: {
        source: 'phone', w: 1290, h: 2796, max: 10, store: 'App Store',
        slot: 'iPhone 6.9" (older size)', sizes: IPHONE_69
    },
    iphone65: {
        source: 'phone', w: 1242, h: 2688, max: 10, store: 'App Store',
        slot: 'iPhone 6.5" (without a 6.9" set)',
        sizes: [[1242, 2688], [1284, 2778]]
    },
    ipad: {
        source: 'tablet', w: 2048, h: 2732, max: 10, store: 'App Store',
        slot: 'iPad 13"', sizes: [[2064, 2752], [2048, 2732]]
    },
    android: {
        source: 'androidphone', fallback: 'phone', w: 1080, h: 1920,
        max: 8, min: 2, bleed: 1.15, store: 'Google Play', slot: 'Phone',
        sides: [320, 3840], ratio: 2.3
    },
    androidtablet: {
        source: 'androidtablet', fallback: 'tablet', w: 1440, h: 2560,
        max: 8, bleed: 1.1, store: 'Google Play',
        slot: '7" and 10" tablet', sides: [1080, 3840], ratio: 2.3
    }
};

export const isImage = file => /\.(png|jpe?g)$/i.test(file);
export const isRawShot = file => /^\d\d-.*\.png$/.test(file);

export const FEATURE = { w: 1024, h: 500 };

const TEXTS_FILE = join(REPO, 'scripts', 'shots', 'texts.json');

export const TEXTS = existsSync(TEXTS_FILE)
    ? JSON.parse(readFileSync(TEXTS_FILE, 'utf8'))
    : { captions: {}, mockups: {} };

export function appLocales() {
    const dir = join(APP, 'src', 'i18n', 'locales');
    const index = readFileSync(join(dir, 'index.ts'), 'utf8');
    const first = index.match(/DEFAULT_LOCALE = '([^']+)'/)?.[1];
    const codes = readdirSync(dir, { withFileTypes: true })
        .map(e => e.isDirectory()
            ? (existsSync(join(dir, e.name, 'index.ts')) ? e.name : null)
            : (e.name.endsWith('.ts') && e.name !== 'index.ts'
                ? e.name.slice(0, -3) : null))
        .filter(Boolean);
    return [first, ...codes.filter(c => c !== first)].filter(Boolean);
}

export const FONTS = existsSync(join(APP, 'assets', 'fonts'))
    ? readdirSync(join(APP, 'assets', 'fonts'))
        .filter(f => /\.(ttf|otf)$/i.test(f))
        .map(f => join(APP, 'assets', 'fonts', f))
    : [];

export function renderPng(svg) {
    const image = new Resvg(svg, {
        font: {
            fontFiles: FONTS,
            loadSystemFonts: true,
            defaultFontFamily: 'sans-serif'
        }
    }).render();
    return encodeRgb(image.pixels, image.width, image.height);
}

export function pngSize(buf) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export function dataUri(buf) {
    return `data:image/png;base64,${buf.toString('base64')}`;
}

export function readPixels(buf) {
    const { w, h } = pngSize(buf);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" `
        + `height="${h}"><image href="${dataUri(buf)}" width="${w}" `
        + `height="${h}"/></svg>`;
    const image = new Resvg(svg).render();
    return { w, h, data: Buffer.from(image.pixels) };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return c >>> 0;
});

function crc32(buf) {
    let c = 0xffffffff;
    for (const byte of buf) {
        c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
    return Buffer.concat([head, data, crc]);
}

export function encodeRgb(rgba, w, h) {
    const rows = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) {
        const row = y * (w * 3 + 1);
        for (let x = 0; x < w; x++) {
            const src = (y * w + x) * 4;
            const dst = row + 1 + x * 3;
            rows[dst] = rgba[src];
            rows[dst + 1] = rgba[src + 1];
            rows[dst + 2] = rgba[src + 2];
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(rows, { level: 9 })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

export function esc(s) {
    return String(s)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
}

export function parseArgs(argv) {
    return Object.fromEntries(argv.map(a => {
        const [k, ...v] = a.replace('--', '').split('=');
        return [k, v.length ? v.join('=') : true];
    }));
}
