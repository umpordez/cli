#!/usr/bin/env node
/**
 * clean-ipad-corner — iPadOS draws a window grabber (a small grey arc)
 * in the bottom-right corner of every app, and simulator screenshots
 * keep it. It is system chrome, so it goes: each row of the corner
 * square takes the pixel just left of it (tab bars and sheets are flat
 * there, so the fix doesn't show).
 *
 *   node scripts/shots/clean-ipad-corner.mjs <dir|file.png> [...]
 *
 * screenshots-capture.sh runs it after every `tablet` capture.
 */

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeRgb, readPixels } from './lib.mjs';

const SIZE = 84;

function clean(file) {
    const { w, h, data } = readPixels(readFileSync(file));
    for (let y = h - SIZE; y < h; y++) {
        const src = (y * w + (w - SIZE - 1)) * 4;
        for (let x = w - SIZE; x < w; x++) {
            data.copy(data, (y * w + x) * 4, src, src + 4);
        }
    }
    writeFileSync(file, encodeRgb(data, w, h));
}

let count = 0;
for (const arg of process.argv.slice(2)) {
    const files = statSync(arg).isDirectory()
        ? readdirSync(arg)
            .filter(f => /^\d\d-.*\.png$/.test(f))
            .map(f => join(arg, f))
        : [arg];
    for (const file of files) {
        clean(file);
        count++;
    }
}
console.log(`  ✓ iPad corner cleaned on ${count} image(s)`);
