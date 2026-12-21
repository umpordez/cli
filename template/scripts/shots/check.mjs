#!/usr/bin/env node
/**
 * check — list every store image and check it against what App Store
 * Connect and Google Play accept, before an upload bounces:
 *
 * - App Store: the exact sizes of each slot, 1 to 10 per language.
 * - Play: sides in range, long side ≤ 2.3 × the short one, 2 to 8 per
 *   language, ≤ 8 MB; a note when it misses what Play asks to feature
 *   an app (9:16, 1080 px or more).
 * - Both: PNG with no alpha (or JPEG), the same screens in every
 *   language; the Play feature graphic at exactly 1024×500.
 *
 *   node scripts/shots/check.mjs                 every file, then a table
 *   node scripts/shots/check.mjs --quiet         only the table
 *   node scripts/shots/check.mjs --source=mock   screenshots/mock/store
 *
 * Exits 1 when a file would be rejected. shots.sh runs it at the end.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
    APP, FEATURE, PRESETS, SHOTS, appLocales, parseArgs
} from './lib.mjs';

const MAX_BYTES = 8 * 1024 * 1024;
const PNG_SIG = '89504e470d0a1a0a';

/** { w, h, alpha } from the file header; null if not PNG or JPEG. */
function imageInfo(file) {
    const buf = readFileSync(file);
    if (buf.subarray(0, 8).toString('hex') === PNG_SIG) {
        const type = buf[25];
        return {
            w: buf.readUInt32BE(16),
            h: buf.readUInt32BE(20),
            // 4 and 6 carry alpha; a palette (3) may, through tRNS.
            alpha: type === 4 || type === 6
                || (type === 3 && buf.includes('tRNS'))
        };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
        let i = 2;
        while (i < buf.length) {
            const marker = buf[i + 1];
            if (marker >= 0xc0 && marker <= 0xc3) {
                return {
                    w: buf.readUInt16BE(i + 7),
                    h: buf.readUInt16BE(i + 5),
                    alpha: false
                };
            }
            i += 2 + buf.readUInt16BE(i + 2);
        }
    }
    return null;
}

function problems(preset, info, bytes) {
    const out = [];
    const notes = [];
    if (!info) {
        return { out: ['not a PNG or JPEG'], notes };
    }
    if (info.alpha) {
        out.push('has alpha (stores want opaque)');
    }
    if (bytes > MAX_BYTES) {
        out.push(`${(bytes / 1048576).toFixed(1)} MB, over 8 MB`);
    }
    const { w, h } = info;
    if (preset.sizes) {
        const ok = preset.sizes.some(([a, b]) =>
            (w === a && h === b) || (w === b && h === a));
        if (!ok) {
            out.push(`${w}×${h} is not one of `
                + preset.sizes.map(s => s.join('×')).join(', '));
        }
    }
    if (preset.sides) {
        const [lo, hi] = preset.sides;
        const short = Math.min(w, h);
        const long = Math.max(w, h);
        if (short < lo || long > hi) {
            out.push(`sides must be ${lo}–${hi} px`);
        }
        if (long > short * preset.ratio) {
            out.push(`long side over ${preset.ratio} × the short one`);
        }
        if (short < 1080 || Math.abs(long / short - 16 / 9) > 0.01) {
            notes.push('not 9:16 at 1080 px+: Play won\'t feature it');
        }
    }
    return { out, notes };
}

const opts = parseArgs(process.argv.slice(2));
const root = join(opts.source === 'mock' ? join(SHOTS, 'mock') : SHOTS,
    'store');
const quiet = !!opts.quiet;
const show = file => relative(APP, file);

if (!existsSync(root)) {
    console.error(`Nothing to check: ${show(root)} doesn't exist yet.`);
    process.exit(1);
}

const locales = appLocales();
const rows = [];
let errors = 0;
let total = 0;

console.log(`\nStore images in ${relative(join(APP, '..', '..'), root)}/`);
for (const [name, preset] of Object.entries(PRESETS)) {
    const dir = join(root, name);
    if (!existsSync(dir)) {
        continue;
    }
    const counts = {};
    let bad = 0;
    let size = '';
    const notes = new Set();
    if (!quiet) {
        console.log(`\n${preset.store} · ${preset.slot}  (${name}/)`);
    }
    for (const locale of readdirSync(dir).sort()) {
        const ldir = join(dir, locale);
        if (!statSync(ldir).isDirectory()) {
            continue;
        }
        const files = readdirSync(ldir)
            .filter(f => /\.(png|jpe?g)$/i.test(f)).sort();
        counts[locale] = files;
        for (const f of files) {
            const file = join(ldir, f);
            const bytes = statSync(file).size;
            const info = imageInfo(file);
            const { out, notes: n } = problems(preset, info, bytes);
            n.forEach(x => notes.add(x));
            size = info ? `${info.w}×${info.h}` : '?';
            total++;
            if (out.length) {
                bad++;
                errors++;
            }
            if (!quiet || out.length) {
                console.log(`  ${out.length ? '✗' : '✓'} ${locale}/${f}`
                    .padEnd(42) + `${size.padEnd(10)} `
                    + `${(bytes / 1024).toFixed(0).padStart(5)} KB`
                    + (out.length ? `  ${out.join('; ')}` : ''));
            }
        }
        const min = preset.min ?? 1;
        if (files.length < min || files.length > preset.max) {
            console.log(`  ✗ ${locale}: ${files.length} images, `
                + `${preset.store} takes ${min}–${preset.max}`);
            bad++;
            errors++;
        }
    }
    // Same screens in every language.
    const base = counts[locales[0]] ?? Object.values(counts)[0] ?? [];
    for (const [locale, files] of Object.entries(counts)) {
        const missing = base.filter(f => !files.includes(f));
        if (missing.length) {
            console.log(`  ! ${locale} lacks ${missing.join(', ')}`);
        }
    }
    for (const locale of locales) {
        if (!counts[locale]) {
            console.log(`  ! no ${locale}/ (the app speaks it)`);
        }
    }
    for (const note of notes) {
        console.log(`  · ${note}`);
    }
    const perLocale = Object.entries(counts)
        .map(([l, f]) => `${l} ${f.length}`).join(', ');
    rows.push([`${preset.store} ${preset.slot}`, `${name}/`, size,
        perLocale, bad ? `✗ ${bad}` : '✓']);
}

const fdir = join(root, 'feature-graphic');
if (existsSync(fdir)) {
    if (!quiet) {
        console.log('\nGoogle Play · Feature graphic  (feature-graphic/)');
    }
    let bad = 0;
    const files = readdirSync(fdir).filter(f => /\.(png|jpe?g)$/i.test(f));
    for (const f of files) {
        const info = imageInfo(join(fdir, f));
        const ok = info && !info.alpha
            && info.w === FEATURE.w && info.h === FEATURE.h;
        total++;
        if (!ok) {
            bad++;
            errors++;
        }
        if (!quiet || !ok) {
            console.log(`  ${ok ? '✓' : '✗'} ${f}`.padEnd(42)
                + (info ? `${info.w}×${info.h}` : '?')
                + (ok ? '' : `  must be ${FEATURE.w}×${FEATURE.h}, opaque`));
        }
    }
    rows.push(['Google Play Feature graphic', 'feature-graphic/',
        `${FEATURE.w}×${FEATURE.h}`, `${files.length} files`,
        bad ? `✗ ${bad}` : '✓']);
}

if (!rows.length) {
    console.error('No store images yet: run ./scripts/shots.sh');
    process.exit(1);
}

const widths = [0, 1, 2, 3].map(i =>
    Math.max(...rows.map(r => r[i].length)));
console.log('\nSummary');
for (const r of rows) {
    console.log('  ' + r.slice(0, 4).map((c, i) => c.padEnd(widths[i]))
        .join('  ') + '  ' + r[4]);
}
console.log(`\n${total} files, ${errors ? `${errors} problem(s)` : 'all '
    + 'accepted by the stores'}. Open every image before uploading.`);
console.log('Play takes the same tablet set in its 7" and 10" slots.');
process.exit(errors ? 1 : 0);
