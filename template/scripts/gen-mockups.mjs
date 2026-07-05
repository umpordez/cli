#!/usr/bin/env node
/**
 * gen-mockups — render headless store-screen mockups straight to PNGs,
 * no simulator required. Runs anywhere in ~1s and feeds frame-shots.mjs.
 *
 *   node scripts/gen-mockups.mjs     # → screenshots/raw + raw-tablet
 *   node scripts/frame-shots.mjs     # → screenshots/store/**
 *
 * This ships as a STARTING POINT — the screens below are generic
 * placeholders in your brand color. Edit SCREENS (which screens, what
 * they show) and the copy in LABELS to recreate your real app. Both
 * stores allow marketing recreations of the UI.
 *
 * Requires @resvg/resvg-js in the mobile app (add it as a devDependency
 * if missing: `cd mobile/{{PROJECT_SLUG}} && npm i -D @resvg/resvg-js`).
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(REPO, 'mobile', '{{PROJECT_SLUG}}');
const require = createRequire(join(APP, 'package.json'));
const { Resvg } = require('@resvg/resvg-js');

const SHOTS = join(APP, 'screenshots');

// Brand + neutral surface palette.
const PRIMARY = '{{PRIMARY_COLOR}}';
const INK = '#0B0F12';
const CARD = '#151A1E';
const LINE = '#242B31';
const MUTED = '#3A434B';
const TEXT = '#E7EBEE';

// Per-locale copy. Add locales freely; each becomes a raw/<locale>/ dir.
const LABELS = {
    'pt-BR': {
        greeting: 'Olá 👋',
        tabs: ['Início', 'Explorar', 'Biblioteca', 'Perfil'],
        titles: ['Sua tela inicial', 'Explore', 'Biblioteca', 'Perfil'],
    },
    en: {
        greeting: 'Hi 👋',
        tabs: ['Home', 'Explore', 'Library', 'Profile'],
        titles: ['Your home', 'Explore', 'Library', 'Profile'],
    },
};

// One entry per screenshot; `active` picks the highlighted tab.
const SCREENS = [
    { active: 0 },
    { active: 1 },
    { active: 2 },
    { active: 3 },
];

const DEVICES = {
    raw: { w: 1080, h: 2340 },          // phone
    'raw-tablet': { w: 1600, h: 2560 }, // tablet (portrait)
};

function screenSvg(w, h, labels, screen) {
    const pad = Math.round(w * 0.06);
    const tabW = w / labels.tabs.length;
    const tabY = h - Math.round(h * 0.09);
    const tabs = labels.tabs.map((label, i) => {
        const cx = tabW * i + tabW / 2;
        const on = i === screen.active;
        return `
        <rect x="${cx - 26}" y="${tabY}" width="52" height="52" rx="14" fill="${on ? PRIMARY : MUTED}"/>
        <text x="${cx}" y="${tabY + 96}" text-anchor="middle" font-family="sans-serif" font-size="30" fill="${on ? TEXT : MUTED}">${label}</text>`;
    }).join('');

    const rows = [0, 1, 2, 3].map(i => {
        const y = Math.round(h * 0.46) + i * Math.round(h * 0.1);
        return `
        <rect x="${pad}" y="${y}" width="${w - pad * 2}" height="${Math.round(h * 0.085)}" rx="26" fill="${CARD}" stroke="${LINE}" stroke-width="2"/>
        <rect x="${pad + 30}" y="${y + 28}" width="70" height="70" rx="18" fill="${PRIMARY}" opacity="0.22"/>
        <rect x="${pad + 130}" y="${y + 34}" width="${Math.round(w * 0.4)}" height="20" rx="10" fill="${MUTED}"/>
        <rect x="${pad + 130}" y="${y + 70}" width="${Math.round(w * 0.26)}" height="16" rx="8" fill="${LINE}"/>`;
    }).join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${INK}"/>
  <text x="${pad}" y="${Math.round(h * 0.11)}" font-family="sans-serif" font-size="34" fill="${MUTED}">${labels.greeting}</text>
  <text x="${pad}" y="${Math.round(h * 0.155)}" font-family="sans-serif" font-weight="800" font-size="72" fill="${TEXT}">${labels.titles[screen.active]}</text>
  <rect x="${pad}" y="${Math.round(h * 0.2)}" width="${w - pad * 2}" height="${Math.round(h * 0.2)}" rx="34" fill="${PRIMARY}"/>
  <rect x="${pad + 44}" y="${Math.round(h * 0.24)}" width="${Math.round(w * 0.3)}" height="24" rx="12" fill="#000000" opacity="0.35"/>
  <rect x="${pad + 44}" y="${Math.round(h * 0.29)}" width="${Math.round(w * 0.5)}" height="44" rx="16" fill="#000000" opacity="0.5"/>
  ${rows}
  <rect x="0" y="${tabY - 24}" width="${w}" height="2" fill="${LINE}"/>
  ${tabs}
</svg>`;
}

function render(svg, w) {
    return new Resvg(svg, {
        fitTo: { mode: 'width', value: w },
        font: { loadSystemFonts: true, defaultFontFamily: 'sans-serif' },
    }).render().asPng();
}

let count = 0;
for (const [dir, dev] of Object.entries(DEVICES)) {
    for (const [locale, labels] of Object.entries(LABELS)) {
        const outDir = join(SHOTS, dir, locale);
        mkdirSync(outDir, { recursive: true });
        SCREENS.forEach((screen, i) => {
            const png = render(screenSvg(dev.w, dev.h, labels, screen), dev.w);
            const name = String(i).padStart(2, '0');
            writeFileSync(join(outDir, `${name}-screen.png`), png);
            count++;
        });
        console.log(`  ✓ ${dir}/${locale}: ${SCREENS.length} screens`);
    }
}
console.log(`Done — ${count} raw mockups under mobile/{{PROJECT_SLUG}}/screenshots/`);
