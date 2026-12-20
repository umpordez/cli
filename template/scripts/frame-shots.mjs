#!/usr/bin/env node
/**
 * frame-shots — raw app screenshots → branded, captioned images at the
 * exact sizes App Store Connect and Google Play ask for, plus the Play
 * feature graphic. No design tool: each frame is an SVG (brand
 * gradient, caption, the screen with rounded corners and a shadow)
 * rendered by @resvg/resvg-js into an opaque PNG (stores reject alpha).
 *
 *   node scripts/frame-shots.mjs                    everything
 *   node scripts/frame-shots.mjs --preset=iphone69  one preset (or a,b)
 *   node scripts/frame-shots.mjs --locale=en        one language
 *   node scripts/frame-shots.mjs --only=01,03       some screens
 *   node scripts/frame-shots.mjs --feature          feature graphic only
 *   node scripts/frame-shots.mjs --source=mock      gen-mockups.mjs set
 *   node scripts/frame-shots.mjs --selftest         demo frames, no raw
 *
 * In:  mobile/{{PROJECT_SLUG}}/screenshots/raw*\/<locale>/NN-name.png
 * Out: mobile/{{PROJECT_SLUG}}/screenshots/store/<preset>/<locale>/
 * (--source=mock reads and writes under screenshots/mock/ instead.)
 *
 * NN is the store order and the caption key in scripts/shots/texts.json.
 */

import {
    existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import {
    APP, SHOTS, TEXTS, appLocales, dataUri, esc, parseArgs, pngSize,
    renderPng
} from './shots/lib.mjs';

const NAME = '{{PROJECT_NAME}}';
const BRAND_TOP = '{{PRIMARY_COLOR_DARK}}';
const BRAND_BOT = '{{PRIMARY_COLOR}}';
// Put your brand font first (its files in assets/fonts). Static fonts
// only: resvg draws variable ones (like Inter) at a single weight.
const FONT = "'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif";

// Raw sets, by the device that made them (screenshots-capture.sh).
const RAW = {
    phone: 'raw',
    tablet: 'raw-tablet',
    androidphone: 'raw-android',
    androidtablet: 'raw-androidtablet'
};

// Exact canvases the stores accept. `max`: Play shows at most 8, Apple
// 10. `fallback`: Play frames the iOS set until Android captures exist.
const PRESETS = {
    // App Store 6.9" (iPhone 17 Pro Max): the one Apple requires.
    iphone69: { source: 'phone', w: 1320, h: 2868, max: 10 },
    // App Store 6.9" slot also takes this one (iPhone 16 Plus class).
    iphone: { source: 'phone', w: 1290, h: 2796, max: 10 },
    // App Store 6.5": only asked for when there is no 6.9" set.
    iphone65: { source: 'phone', w: 1242, h: 2688, max: 10 },
    // App Store 13" iPad: required when app.json supportsTablet.
    ipad: { source: 'tablet', w: 2048, h: 2732, max: 10 },
    android: {
        source: 'androidphone', fallback: 'phone', w: 1080, h: 2340, max: 8
    },
    androidtablet: {
        source: 'androidtablet', fallback: 'tablet', w: 1600, h: 2560, max: 8
    }
};

// Dark captions on a light brand color, white ones otherwise.
function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const INK = luminance(BRAND_BOT) > 0.45 ? '#0B0F12' : '#FFFFFF';

function wrap(text, maxChars) {
    const lines = [];
    let cur = '';
    for (const word of text.split(' ').filter(Boolean)) {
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
    return lines;
}

/** Shrinks the font until the text fits in two lines. */
function fit(text, width, size, charW) {
    let lines = wrap(text, Math.floor(width / (size * charW)));
    while (lines.length > 2) {
        size = Math.round(size * 0.92);
        lines = wrap(text, Math.floor(width / (size * charW)));
    }
    return { lines, size };
}

const background = (w, h, x2 = 0, y2 = 1) => `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="${x2}" y2="${y2}">
      <stop offset="0" stop-color="${BRAND_TOP}"/>
      <stop offset="1" stop-color="${BRAND_BOT}"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>`;

/** Sizes scale with the canvas width, so every preset looks alike. */
function frameSvg(preset, caption, raw) {
    const { w, h } = preset;
    const u = w / 1320;
    const wide = w > h * 0.7;
    const side = Math.round(w * (wide ? 0.13 : 0.1));
    const top = Math.round(h * 0.055);
    const textW = w - side;
    const base = Math.round(84 * u * (wide ? 0.8 : 1));
    const { lines: head, size: capSize } = fit(
        caption?.h ?? '', textW, base, 0.56
    );
    const { lines: sub, size: subSize } = fit(
        caption?.s ?? '', textW, Math.round(base * 0.52), 0.52
    );
    const headLine = capSize * 1.15;
    const subLine = subSize * 1.35;
    let y = top;
    const texts = [];
    for (const line of head) {
        y += headLine;
        texts.push(`<text x="${w / 2}" y="${y}" text-anchor="middle" `
            + `font-family="${FONT}" font-weight="700" font-size="${capSize}" `
            + `letter-spacing="${-capSize * 0.01}" fill="${INK}">`
            + `${esc(line)}</text>`);
    }
    y += sub.length ? subSize * 0.5 : 0;
    for (const line of sub) {
        y += subLine;
        texts.push(`<text x="${w / 2}" y="${y}" text-anchor="middle" `
            + `font-family="${FONT}" font-weight="500" font-size="${subSize}" `
            + `fill="${INK}" fill-opacity="0.85">${esc(line)}</text>`);
    }

    const { w: rw, h: rh } = pngSize(raw);
    const gap = Math.round(h * 0.035);
    const shotTop = y + gap;
    let shotW = w - side * 2;
    let shotH = shotW * rh / rw;
    // Bottom of the screen may bleed off the canvas a little: it reads
    // as a device held up, and keeps the screen large.
    const room = (h - shotTop) * 1.04;
    if (shotH > room) {
        shotH = room;
        shotW = shotH * rw / rh;
    }
    const x = (w - shotW) / 2;
    const r = Math.round(shotW * 0.07);

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${background(w, h)}
  <defs>
    <clipPath id="round"><rect x="${x}" y="${shotTop}" width="${shotW}" height="${shotH}" rx="${r}"/></clipPath>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="${24 * u}" stdDeviation="${40 * u}" flood-color="#000" flood-opacity="0.3"/>
    </filter>
  </defs>
  <ellipse cx="${w / 2}" cy="${shotTop + shotH * 0.3}" rx="${w * 0.64}" ry="${h * 0.26}" fill="#FFFFFF" opacity="0.08"/>
  ${texts.join('\n  ')}
  <rect x="${x}" y="${shotTop}" width="${shotW}" height="${shotH}" rx="${r}" fill="#000" filter="url(#shadow)"/>
  <image href="${dataUri(raw)}" x="${x}" y="${shotTop}" width="${shotW}" height="${shotH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#round)"/>
  <rect x="${x}" y="${shotTop}" width="${shotW}" height="${shotH}" rx="${r}" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="${3 * u}"/>
</svg>`;
}

// ── Google Play feature graphic (1024×500) ──────────────────────────
// Brand gradient, the app icon and the name. No claims or prices: Play
// rejects them on this image. One image serves every language.
function featureGraphic(root) {
    const W = 1024;
    const H = 500;
    const iconFile = join(APP, 'assets', 'icon.png');
    const s = 176;
    const ix = 112;
    const iy = (H - s) / 2;
    const icon = existsSync(iconFile)
        ? `<image href="${dataUri(readFileSync(iconFile))}" x="${ix}" y="${iy}" width="${s}" height="${s}" clip-path="url(#ic)"/>`
        : `<text x="${ix + s / 2}" y="${iy + s * 0.68}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${s * 0.55}" fill="${BRAND_BOT}">${esc(NAME[0] ?? '')}</text>`;
    const size = Math.min(104, Math.floor(560 / (NAME.length * 0.6)));
    // Optional line under the name: "feature": { "tagline": "…" } in
    // shots/texts.json (one language: the image serves them all).
    const tagline = TEXTS.feature?.tagline ?? '';
    const tagSize = 34;
    const nameY = tagline
        ? H / 2 - tagSize * 0.4
        : H / 2 + size * 0.36;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  ${background(W, H, 1, 1)}
  <defs>
    <clipPath id="ic"><rect x="${ix}" y="${iy}" width="${s}" height="${s}" rx="${s * 0.22}"/></clipPath>
    <filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="22" flood-color="#000" flood-opacity="0.28"/></filter>
  </defs>
  <circle cx="${W * 0.88}" cy="${H * 0.08}" r="260" fill="#FFFFFF" opacity="0.08"/>
  <circle cx="${W * 0.05}" cy="${H * 1.05}" r="200" fill="#FFFFFF" opacity="0.06"/>
  <rect x="${ix}" y="${iy}" width="${s}" height="${s}" rx="${s * 0.22}" fill="#FFFFFF" filter="url(#sh)"/>
  ${icon}
  <text x="${ix + s + 56}" y="${nameY}" font-family="${FONT}" font-weight="700" font-size="${size}" letter-spacing="${-size * 0.02}" fill="${INK}">${esc(NAME)}</text>
  ${tagline ? `<text x="${ix + s + 60}" y="${nameY + tagSize * 1.9}" font-family="${FONT}" font-weight="500" font-size="${tagSize}" fill="${INK}" opacity="0.92">${esc(tagline)}</text>` : ''}
</svg>`;
    const dir = join(root, 'feature-graphic');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'feature-graphic.png'), renderPng(svg));
    console.log(`  ✓ feature-graphic/feature-graphic.png (${W}×${H})`);
}

function caption(key, locale) {
    const byLocale = TEXTS.captions[key] ?? {};
    return byLocale[locale] ?? byLocale[appLocales()[0]] ?? null;
}

// A set counts once it holds screens of its own, beyond a 00 recreation.
function hasShots(dir) {
    return existsSync(dir) && readdirSync(dir).some(l =>
        existsSync(join(dir, l))
        && readdirSync(join(dir, l))
            .some(f => /^\d\d-.*\.png$/.test(f) && !f.startsWith('00')));
}

function frameAll(base, opts) {
    const wanted = opts.preset ? String(opts.preset).split(',') : null;
    const only = opts.only ? String(opts.only).split(',') : null;
    const unknown = (wanted ?? []).filter(p => !PRESETS[p]);
    if (unknown.length) {
        console.error(`Unknown preset: ${unknown.join(', ')}`);
        console.error(`Presets: ${Object.keys(PRESETS).join(', ')}`);
        process.exit(1);
    }
    if (!Object.values(RAW).some(d => existsSync(join(base, d)))) {
        console.error(`No raw screenshots in ${base}.`);
        console.error('  ./scripts/shots.sh          capture on simulators');
        console.error('  ./scripts/shots.sh --mock   or draw mockups');
        process.exit(1);
    }

    let count = 0;
    for (const [name, preset] of Object.entries(PRESETS)) {
        if (wanted && !wanted.includes(name)) {
            continue;
        }
        let source = preset.source;
        if (
            !hasShots(join(base, RAW[source]))
            && preset.fallback
            && hasShots(join(base, RAW[preset.fallback]))
        ) {
            source = preset.fallback;
            console.log(`  ! ${name}: no ${RAW[preset.source]}/ yet, `
                + `framing ${RAW[source]}/`);
        }
        const rawRoot = join(base, RAW[source]);
        if (!existsSync(rawRoot)) {
            console.log(`  – ${name}: skipped (no ${RAW[source]}/)`);
            continue;
        }
        for (const locale of readdirSync(rawRoot)) {
            if (opts.locale && locale !== opts.locale) {
                continue;
            }
            const files = readdirSync(join(rawRoot, locale))
                .filter(f => /^\d\d-.*\.png$/.test(f))
                .sort()
                .slice(0, preset.max)
                .filter(f => !only || only.includes(f.slice(0, 2)));
            const out = join(base, 'store', name, locale);
            mkdirSync(out, { recursive: true });
            if (!only) {
                for (const old of readdirSync(out)) {
                    rmSync(join(out, old));
                }
            }
            for (const file of files) {
                const raw = readFileSync(join(rawRoot, locale, file));
                const svg = frameSvg(
                    preset, caption(file.slice(0, 2), locale), raw
                );
                writeFileSync(join(out, file), renderPng(svg));
                count++;
            }
            console.log(`  ✓ ${name}/${locale}: ${files.length} frames`);
        }
    }
    if (!wanted && !only && !opts.locale) {
        featureGraphic(join(base, 'store'));
    }
    console.log(`Done: ${count} images in ${join(base, 'store')}`);
}

function selftest() {
    const demo = `<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="2868">
      <rect width="1320" height="2868" fill="#0F1416"/>
      <rect x="90" y="360" width="1140" height="300" rx="40" fill="${BRAND_BOT}"/>
      ${[0, 1, 2, 3].map(i => `<rect x="90" y="${760 + i * 240}" width="1140" height="200" rx="32" fill="#1C2328"/>`).join('')}
    </svg>`;
    const raw = renderPng(demo);
    const out = join(SHOTS, 'store', '_selftest');
    mkdirSync(out, { recursive: true });
    const locale = appLocales()[0];
    const first = Object.keys(TEXTS.captions).sort()[0];
    for (const [name, preset] of Object.entries(PRESETS)) {
        const png = renderPng(frameSvg(preset, caption(first, locale), raw));
        const { w, h } = pngSize(png);
        if (w !== preset.w || h !== preset.h || png[25] !== 2) {
            console.error(`  ✗ ${name}: ${w}×${h}, color type ${png[25]}`);
            process.exit(1);
        }
        writeFileSync(join(out, `${name}.png`), png);
        console.log(`  ✓ ${name}.png (${w}×${h}, no alpha)`);
    }
    featureGraphic(out);
    console.log(`Self-test frames: ${out}`);
}

const opts = parseArgs(process.argv.slice(2));
const base = opts.source === 'mock' ? join(SHOTS, 'mock') : SHOTS;
if (opts.selftest) {
    selftest();
} else if (opts.feature) {
    featureGraphic(join(base, 'store'));
} else {
    frameAll(base, opts);
}
