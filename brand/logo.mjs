import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const LOGO_FILES = ['brand/logo.svg', 'brand/logo.png'];
const LOGO_FORMATS = ['svg', 'png'];
const LOGO_RENDER_SIZE = 1536;
const MIN_LOGO_SIDE = 512;
const MAX_LOGO_RATIO = 2;

function densityFor({ width, height }) {
    const fit = 72 * LOGO_RENDER_SIZE / Math.max(width, height);
    return Math.min(100000, Math.max(1, fit));
}

export async function readLogo(file) {
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        return { error: `There is no file at ${file}.` };
    }
    const source = await fs.promises.readFile(file);
    try {
        const meta = await sharp(source).metadata();
        const drawn = await sharp(
            source,
            meta.format === 'svg' ? { density: densityFor(meta) } : {}
        ).ensureAlpha().png().toBuffer();
        const corner = await sharp(drawn)
            .extract({ left: 0, top: 0, width: 1, height: 1 })
            .raw().toBuffer();
        const solid = corner[3] !== 0;
        const { data: image, info } = await (
            solid ? sharp(drawn) : sharp(drawn).trim()
        ).png().toBuffer({ resolveWithObject: true });
        const { channels } = await sharp(image).stats();
        return {
            source,
            format: meta.format,
            solid,
            empty: channels[3].max === 0,
            image,
            width: info.width,
            height: info.height
        };
    } catch (err) {
        return {
            error: `${file} is not an image that can be read: ${err.message}`
        };
    }
}

export function logoProblem({ format, empty, width, height }) {
    const [short, long] = [width, height].sort((a, b) => a - b);
    if (!LOGO_FORMATS.includes(format)) {
        return `The logo is a ${format} file. Save it as SVG or PNG.`;
    }
    if (empty) {
        return 'The logo is empty: every pixel is transparent.';
    }
    if (long > short * MAX_LOGO_RATIO) {
        return `The logo is too ${width > height ? 'wide' : 'tall'} for an `
            + `icon (${(long / short).toFixed(1)} to 1, the limit is `
            + `${MAX_LOGO_RATIO} to 1). Use only the symbol, without the `
            + 'name next to it.';
    }
    if (format === 'png' && long < MIN_LOGO_SIDE) {
        return `The logo is too small: ${width} x ${height} pixels without `
            + `the empty margin. A PNG needs ${MIN_LOGO_SIDE} on its longer `
            + 'side; an SVG can have any size.';
    }
    return null;
}

function setAsideName(projectDir, rel, bytes) {
    const isTaken = name => {
        const file = path.join(projectDir, name);
        return fs.existsSync(file) && !fs.readFileSync(file).equals(bytes);
    };
    let i = 1;
    while (isTaken(rel.replace('logo.', `logo-old-${i}.`))) {
        i++;
    }
    return rel.replace('logo.', `logo-old-${i}.`);
}

export function setLogo(projectDir, logo) {
    const target = logo && `brand/logo.${logo.format}`;
    const aside = [];
    for (const rel of LOGO_FILES) {
        const file = path.join(projectDir, rel);
        if (!fs.existsSync(file)) {
            continue;
        }
        const bytes = fs.readFileSync(file);
        if (rel === target && bytes.equals(logo.source)) {
            continue;
        }
        const old = setAsideName(projectDir, rel, bytes);
        fs.renameSync(file, path.join(projectDir, old));
        aside.push(old);
    }
    if (logo) {
        fs.mkdirSync(path.join(projectDir, 'brand'), { recursive: true });
        fs.writeFileSync(path.join(projectDir, target), logo.source);
    }
    return { saved: target, aside };
}

export function brandSource(projectDir) {
    return LOGO_FILES
        .map(rel => path.join(projectDir, rel))
        .find(file => fs.existsSync(file)) ?? null;
}
