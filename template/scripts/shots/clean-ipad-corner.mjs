import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeRgb, isRawShot, readPixels } from './lib.mjs';

const CORNER_SIZE = 84;

function clean(file) {
    const { w, h, data } = readPixels(readFileSync(file));
    for (let y = h - CORNER_SIZE; y < h; y++) {
        const src = (y * w + (w - CORNER_SIZE - 1)) * 4;
        for (let x = w - CORNER_SIZE; x < w; x++) {
            data.copy(data, (y * w + x) * 4, src, src + 4);
        }
    }
    writeFileSync(file, encodeRgb(data, w, h));
}

let count = 0;
for (const arg of process.argv.slice(2)) {
    const files = statSync(arg).isDirectory()
        ? readdirSync(arg)
            .filter(isRawShot)
            .map(f => join(arg, f))
        : [arg];
    for (const file of files) {
        clean(file);
        count++;
    }
}
console.log(`  ✓ iPad corner cleaned on ${count} image(s)`);
