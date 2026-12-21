#!/usr/bin/env node
/**
 * gen-mockups — draw store screens with no simulator, in about a
 * second. For a first listing, a quick preview of the captions, or a
 * machine without Xcode / Android Studio. Real captures
 * (scripts/shots.sh) look better: use these until you have them.
 *
 *   node scripts/gen-mockups.mjs                 → screenshots/mock/raw*
 *   node scripts/frame-shots.mjs --source=mock   → screenshots/mock/store
 *
 * (`./scripts/shots.sh --mock` runs both, then checks the sizes.)
 *
 * A starting point: generic screens in the brand color. Which screens
 * and their copy are in scripts/shots/texts.json ("mockups"); file
 * names match the real captures, so the captions are shared. Both
 * stores allow marketing recreations of the UI.
 */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SHOTS, TEXTS, appLocales, esc, renderPng } from './shots/lib.mjs';

const PRIMARY = '{{PRIMARY_COLOR}}';
const INK = '#0B0F12';
const CARD = '#151A1E';
const LINE = '#242B31';
const MUTED = '#5B6670';
const TEXT = '#E7EBEE';
const FONT = "'Helvetica Neue', Arial, 'DejaVu Sans', sans-serif";

// Native sizes of the simulators and emulators shots.sh uses, so
// every store preset frames a set of its own.
const DEVICES = {
    raw: { w: 1320, h: 2868 },                  // iPhone 17 Pro Max
    'raw-tablet': { w: 2064, h: 2752 },         // iPad Pro 13"
    'raw-android': { w: 1080, h: 2400 },        // phone emulator
    'raw-androidtablet': { w: 1600, h: 2560 }   // tablet emulator
};

function screenSvg(w, h, copy, screen, index) {
    const u = w / 1320;
    const pad = Math.round(w * 0.06);
    const tabW = w / copy.tabs.length;
    const barH = Math.round(h * 0.085);
    const barY = h - barH;
    const tabs = copy.tabs.map((label, i) => {
        const cx = tabW * i + tabW / 2;
        const on = i === screen.tab;
        const color = on ? PRIMARY : MUTED;
        return `<rect x="${cx - 30 * u}" y="${barY + 22 * u}" width="${60 * u}" height="${60 * u}" rx="${16 * u}" fill="${color}" opacity="${on ? 1 : 0.5}"/>
  <text x="${cx}" y="${barY + 122 * u}" text-anchor="middle" font-family="${FONT}" font-weight="600" font-size="${30 * u}" fill="${on ? TEXT : MUTED}">${esc(label)}</text>`;
    }).join('\n  ');

    const rowH = Math.round(h * 0.08);
    const rows = [0, 1, 2, 3].map(i => {
        const y = Math.round(h * 0.47) + i * (rowH + 28 * u);
        return `<rect x="${pad}" y="${y}" width="${w - pad * 2}" height="${rowH}" rx="${28 * u}" fill="${CARD}" stroke="${LINE}" stroke-width="2"/>
  <rect x="${pad + 32 * u}" y="${y + (rowH - 84 * u) / 2}" width="${84 * u}" height="${84 * u}" rx="${22 * u}" fill="${PRIMARY}" opacity="${0.18 + i * 0.12}"/>
  <rect x="${pad + 150 * u}" y="${y + rowH * 0.32}" width="${w * (0.42 - i * 0.04)}" height="${22 * u}" rx="${11 * u}" fill="${MUTED}"/>
  <rect x="${pad + 150 * u}" y="${y + rowH * 0.58}" width="${w * 0.26}" height="${18 * u}" rx="${9 * u}" fill="${LINE}"/>`;
    }).join('\n  ');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${INK}"/>
  <text x="${pad}" y="${h * 0.1}" font-family="${FONT}" font-size="${38 * u}" fill="${MUTED}">${esc(copy.greeting)}</text>
  <text x="${pad}" y="${h * 0.145}" font-family="${FONT}" font-weight="800" font-size="${80 * u}" fill="${TEXT}">${esc(copy.titles[index] ?? '')}</text>
  <rect x="${pad}" y="${h * 0.19}" width="${w - pad * 2}" height="${h * 0.22}" rx="${40 * u}" fill="${PRIMARY}"/>
  <rect x="${pad + 50 * u}" y="${h * 0.235}" width="${w * 0.3}" height="${26 * u}" rx="${13 * u}" fill="#000" opacity="0.3"/>
  <rect x="${pad + 50 * u}" y="${h * 0.28}" width="${w * 0.5}" height="${48 * u}" rx="${18 * u}" fill="#000" opacity="0.45"/>
  ${rows}
  <rect x="0" y="${barY}" width="${w}" height="${barH}" fill="${CARD}"/>
  <rect x="0" y="${barY}" width="${w}" height="2" fill="${LINE}"/>
  ${tabs}
</svg>`;
}

const { screens, copy } = TEXTS.mockups;
const locales = appLocales();
let count = 0;
for (const [dir, { w, h }] of Object.entries(DEVICES)) {
    for (const locale of locales) {
        const text = copy[locale] ?? copy[locales[0]];
        const out = join(SHOTS, 'mock', dir, locale);
        rmSync(out, { recursive: true, force: true });
        mkdirSync(out, { recursive: true });
        screens.forEach((screen, i) => {
            const png = renderPng(screenSvg(w, h, text, screen, i));
            writeFileSync(join(out, `${screen.file}.png`), png);
            count++;
        });
        console.log(`  ✓ mock/${dir}/${locale}: ${screens.length} screens`);
    }
}
console.log(`Done: ${count} mockups in ${join(SHOTS, 'mock')}`);
