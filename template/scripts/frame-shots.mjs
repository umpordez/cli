#!/usr/bin/env node
/**
 * frame-shots — turn raw app screenshots into branded, captioned,
 * store-ready images at the exact sizes Apple / Google require.
 *
 * No design tools: each raw capture is composited into an SVG (brand
 * gradient background + caption + the screenshot with rounded corners
 * and a soft shadow) and rendered to PNG with @resvg/resvg-js.
 * Deterministic and re-runnable.
 *
 * Raw screens come from either:
 *   • scripts/gen-mockups.mjs   (headless, no simulator), or
 *   • Maestro capture           (scripts/screenshots-capture.sh)
 * both write to mobile/{{PROJECT_SLUG}}/screenshots/raw[/-tablet]/<locale>/.
 *
 * Usage:
 *   node scripts/frame-shots.mjs                 # all presets, all locales
 *   node scripts/frame-shots.mjs --preset=iphone
 *   node scripts/frame-shots.mjs --locale=en
 *   node scripts/frame-shots.mjs --selftest      # render a demo frame
 *
 * Numeric file prefixes (00-*, 01-*, …) drive order + caption lookup.
 * Edit CAPTIONS below to mirror docs/store-copy.md.
 */

import {
    readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync
} from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(REPO, 'mobile', '{{PROJECT_SLUG}}');
const require = createRequire(join(APP, 'package.json'));
const { Resvg } = require('@resvg/resvg-js');

const SHOTS = join(APP, 'screenshots');
// Optional bundled brand fonts — drop .ttf files in assets/fonts to use
// them. Without any, resvg falls back to a system sans-serif.
const FONTS = ['Display.ttf', 'Body.ttf']
    .map(f => join(APP, 'assets', 'fonts', f))
    .filter(existsSync);
const FONT_DISPLAY = 'sans-serif';
const FONT_BODY = 'sans-serif';

// ── Brand gradient (from the project's primary color) ───────────────
const BRAND_TOP = '{{PRIMARY_COLOR_DARK}}';   // lifted primary (lighter)
const BRAND_BOT = '{{PRIMARY_COLOR}}';        // primary
const CAPTION_COLOR = '#FFFFFF';

// ── Store size presets ──────────────────────────────────────────────
const PRESETS = {
    // Apple App Store — iPhone 6.9" (1290×2796) / 6.5" accepted.
    iphone: { source: 'phone', w: 1290, h: 2796, radius: 62, capSize: 80, capTop: 150, sideMargin: 130, gap: 66 },
    // Google Play phone (9:19.5).
    android: { source: 'phone', w: 1080, h: 2340, radius: 52, capSize: 66, capTop: 120, sideMargin: 120, gap: 56 },
    // Apple 13" iPad — required when supportsTablet=true.
    ipad: { source: 'tablet', w: 2048, h: 2732, radius: 44, capSize: 92, capTop: 170, sideMargin: 260, gap: 90 },
    // Google Play tablet (portrait 16:10).
    androidtablet: { source: 'tablet', w: 1600, h: 2560, radius: 40, capSize: 74, capTop: 150, sideMargin: 200, gap: 74 },
};

// ── Captions: headline + subtitle per shot ──────────────────────────
// Keyed by the numeric filename prefix. Mirror docs/store-copy.md; the
// first + last carry the strongest download pitch (most visitors only
// see the first 2–3 frames). Add keys as you add screens.
const CAPTIONS = {
    '00': {
        'pt-BR': { h: 'A tela inicial', s: 'Tudo o que importa, à mão' },
        en: { h: 'Your home screen', s: 'Everything that matters, at hand' },
    },
    '01': {
        'pt-BR': { h: 'Explore e encontre', s: 'Busque em um instante' },
        en: { h: 'Explore and find', s: 'Search in an instant' },
    },
    '02': {
        'pt-BR': { h: 'Sua biblioteca', s: 'Organizado do seu jeito' },
        en: { h: 'Your library', s: 'Organized your way' },
    },
    '03': {
        'pt-BR': { h: 'Feito para você', s: 'Local, privado, sem anúncios' },
        en: { h: 'Made for you', s: 'Local, private, no ads' },
    },
};

// ── Helpers ─────────────────────────────────────────────────────────
function pngSize(buf) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function wrap(text, maxChars, maxLines = 2) {
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    for (const word of words) {
        const next = cur ? `${cur} ${word}` : word;
        if (next.length > maxChars && cur) {
            lines.push(cur);
            cur = word;
        } else {
            cur = next;
        }
    }
    if (cur) {
        lines.push(cur);
    }
    return lines.slice(0, maxLines);
}

function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildSvg(preset, caption, imgDataUri, imgW, imgH) {
    const { w, h, radius, capSize, capTop, sideMargin, gap } = preset;
    const head = caption?.h ?? '';
    const sub = caption?.s ?? '';

    const maxImgW = w - sideMargin * 2;
    const maxTextW = w - Math.round(sideMargin * 0.7) * 2;
    const headLines = wrap(head, Math.floor(maxTextW / (capSize * 0.54)));
    const subSize = Math.round(capSize * 0.5);
    const subLines = sub ? wrap(sub, Math.floor(maxTextW / (subSize * 0.52))) : [];
    const headLineH = capSize * 1.16;
    const subLineH = subSize * 1.4;
    const headBottom = capTop + capSize + (headLines.length - 1) * headLineH;
    const subTop = headBottom + (subLines.length ? subSize * 1.7 : 0);
    const capBlock = subLines.length
        ? subTop + (subLines.length - 1) * subLineH + subSize * 0.4
        : headBottom + capSize * 0.2;
    const availH = h - capBlock - gap - Math.round(h * 0.03);

    let drawW = maxImgW;
    let drawH = (drawW * imgH) / imgW;
    if (drawH > availH) {
        drawH = availH;
        drawW = (drawH * imgW) / imgH;
    }
    const drawX = (w - drawW) / 2;
    const drawY = capBlock + gap;

    const caps = headLines.map((line, i) =>
        `<text x="${w / 2}" y="${capTop + capSize + i * headLineH}" text-anchor="middle" ` +
        `font-family="${FONT_DISPLAY}" font-weight="700" font-size="${capSize}" fill="${CAPTION_COLOR}">${esc(line)}</text>`
    ).concat(subLines.map((line, i) =>
        `<text x="${w / 2}" y="${subTop + i * subLineH}" text-anchor="middle" ` +
        `font-family="${FONT_BODY}" font-weight="600" font-size="${subSize}" fill="${CAPTION_COLOR}" fill-opacity="0.82">${esc(line)}</text>`
    )).join('\n');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${BRAND_TOP}"/>
      <stop offset="1" stop-color="${BRAND_BOT}"/>
    </linearGradient>
    <clipPath id="round"><rect x="${drawX}" y="${drawY}" width="${drawW}" height="${drawH}" rx="${radius}" ry="${radius}"/></clipPath>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="24" stdDeviation="40" flood-color="#000000" flood-opacity="0.30"/>
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <ellipse cx="${w / 2}" cy="${drawY + drawH * 0.28}" rx="${w * 0.64}" ry="${h * 0.26}" fill="#FFFFFF" opacity="0.08"/>
  ${caps}
  <rect x="${drawX}" y="${drawY}" width="${drawW}" height="${drawH}" rx="${radius}" ry="${radius}" fill="#000" filter="url(#shadow)"/>
  <image href="${imgDataUri}" x="${drawX}" y="${drawY}" width="${drawW}" height="${drawH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#round)"/>
  <rect x="${drawX}" y="${drawY}" width="${drawW}" height="${drawH}" rx="${radius}" ry="${radius}" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="2"/>
</svg>`;
}

function render(svg, w) {
    return new Resvg(svg, {
        fitTo: { mode: 'width', value: w },
        font: {
            fontFiles: FONTS,
            loadSystemFonts: FONTS.length === 0,
            defaultFontFamily: 'sans-serif'
        },
    }).render().asPng();
}

const RAW_DIR = { phone: 'raw', tablet: 'raw-tablet' };

function selftest() {
    const demo = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2340">
      <rect width="1080" height="2340" fill="#0F1416"/>
      <rect x="80" y="300" width="920" height="240" rx="34" fill="${BRAND_BOT}"/>
      <text x="130" y="440" font-family="${FONT_DISPLAY}" font-weight="700" font-size="120" fill="#FFFFFF">1</text>
    </svg>`;
    const raw = render(demo, 1080);
    const { w, h } = pngSize(raw);
    const uri = `data:image/png;base64,${raw.toString('base64')}`;
    const outDir = join(SHOTS, 'store', '_selftest');
    mkdirSync(outDir, { recursive: true });
    for (const [name, preset] of Object.entries(PRESETS)) {
        writeFileSync(join(outDir, `${name}.png`),
            render(buildSvg(preset, CAPTIONS['00']['pt-BR'], uri, w, h), preset.w));
        console.log(`  ✓ ${name}.png (${preset.w}×${preset.h})`);
    }
    console.log(`Self-test frames → ${outDir}`);
}

function frameAll(opts) {
    const presets = Object.entries(PRESETS).filter(([n]) => !opts.preset || n === opts.preset);
    const anyRaw = Object.values(RAW_DIR).some(d => existsSync(join(SHOTS, d)));
    if (!anyRaw) {
        console.error('No raw screenshots under mobile/{{PROJECT_SLUG}}/screenshots/raw[/-tablet].');
        console.error('Generate them:  node scripts/gen-mockups.mjs');
        console.error('Or preview framing:  node scripts/frame-shots.mjs --selftest');
        process.exit(1);
    }
    let count = 0;
    for (const [presetName, preset] of presets) {
        const rawRoot = join(SHOTS, RAW_DIR[preset.source]);
        if (!existsSync(rawRoot)) {
            console.log(`  – ${presetName}: skipped (no ${RAW_DIR[preset.source]}/ yet)`);
            continue;
        }
        const locales = readdirSync(rawRoot).filter(d => !opts.locale || d === opts.locale);
        for (const locale of locales) {
            const files = readdirSync(join(rawRoot, locale)).filter(f => f.endsWith('.png')).sort();
            const outDir = join(SHOTS, 'store', presetName, locale);
            mkdirSync(outDir, { recursive: true });
            for (const file of files) {
                const key = basename(file).slice(0, 2);
                const caption = CAPTIONS[key]?.[locale] ?? CAPTIONS[key]?.en ?? { h: '', s: '' };
                const raw = readFileSync(join(rawRoot, locale, file));
                const { w, h } = pngSize(raw);
                const uri = `data:image/png;base64,${raw.toString('base64')}`;
                writeFileSync(join(outDir, file), render(buildSvg(preset, caption, uri, w, h), preset.w));
                count++;
            }
            console.log(`  ✓ ${presetName}/${locale}: ${files.length} frames`);
        }
    }
    console.log(`Done — ${count} store images under mobile/{{PROJECT_SLUG}}/screenshots/store/`);
}

const opts = Object.fromEntries(
    process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true])
);
if (opts.selftest) {
    selftest();
} else {
    frameAll(opts);
}
