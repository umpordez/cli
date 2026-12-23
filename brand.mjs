import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { brandPalette } from './brand/color.mjs';
import { GLYPH_NAMES } from './brand/marks.mjs';
import {
    FLAT,
    SMALL,
    STYLES,
    backgroundSvg,
    bannerSvg,
    foregroundSvg,
    iconSvg,
    logoSvg,
    silhouetteSvg
} from './brand/styles.mjs';

export const BRAND_STYLES = STYLES;
export const BRAND_GLYPHS = GLYPH_NAMES;
export const BRAND_SOURCES = ['brand/logo.svg', 'brand/logo.png'];

export function initialsOf(name) {
    const words = name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .split(/[^A-Za-z0-9]+/)
        .filter(Boolean);
    if (!words.length) {
        return 'A';
    }
    return words.slice(0, 2).map(word => word[0]).join('').toUpperCase();
}

export function brandBackground(details) {
    return FLAT[details.brandStyle](brandPalette(details.primaryColor));
}

const dataUri = (type, buffer) =>
    `data:${type};base64,${buffer.toString('base64')}`;

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

async function whiteOf(image, size) {
    const alpha = await sharp(image).ensureAlpha().extractChannel('alpha')
        .toBuffer();
    return sharp({
        create: {
            width: size, height: size, channels: 3, background: '#FFFFFF'
        }
    }).joinChannel(alpha).png().toBuffer();
}

const LOGO_FORMATS = ['svg', 'png'];
const LOGO_DRAWN = 1536;
const LOGO_SMALLEST = 512;
const LOGO_LONGEST_SIDE = 2;

function densityFor({ width, height }) {
    const fit = 72 * LOGO_DRAWN / Math.max(width, height);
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
    if (long > short * LOGO_LONGEST_SIDE) {
        return `The logo is too ${width > height ? 'wide' : 'tall'} for an `
            + `icon (${(long / short).toFixed(1)} to 1, the limit is `
            + `${LOGO_LONGEST_SIDE} to 1). Use only the symbol, without the `
            + 'name next to it.';
    }
    if (format === 'png' && long < LOGO_SMALLEST) {
        return `The logo is too small: ${width} x ${height} pixels without `
            + `the empty margin. A PNG needs ${LOGO_SMALLEST} on its longer `
            + 'side; an SVG can have any size.';
    }
    return null;
}

function setAsideName(projectDir, rel, bytes) {
    for (let i = 1; ; i++) {
        const old = rel.replace('logo.', `logo-old-${i}.`);
        const file = path.join(projectDir, old);
        if (!fs.existsSync(file) || fs.readFileSync(file).equals(bytes)) {
            return old;
        }
    }
}

export function setLogo(projectDir, logo) {
    const target = logo && `brand/logo.${logo.format}`;
    const aside = [];
    for (const rel of BRAND_SOURCES) {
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

async function imageMark(file) {
    const { error, source, image, format } = await readLogo(file);
    if (error) {
        throw new Error(error);
    }
    const color = await sharp(image)
        .resize(768, 768, { fit: 'contain', background: CLEAR })
        .png()
        .toBuffer();
    const raster = {
        kind: 'image',
        color: dataUri('image/png', color),
        white: dataUri('image/png', await whiteOf(color, 768))
    };
    const vector = format === 'svg'
        ? { ...raster, color: dataUri('image/svg+xml', source) }
        : raster;
    return { raster, vector };
}

async function resolveMark({ name, mark, sourcePath }) {
    if (sourcePath) {
        return imageMark(sourcePath);
    }
    const drawn = GLYPH_NAMES.includes(mark)
        ? { kind: 'glyph', name: mark }
        : { kind: 'text', text: mark || initialsOf(name) };
    return { raster: drawn, vector: drawn };
}

function ico(images) {
    const header = Buffer.alloc(6 + images.length * 16);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    let offset = header.length;
    images.forEach(({ size, png }, i) => {
        const at = 6 + i * 16;
        header.writeUInt8(size, at);
        header.writeUInt8(size, at + 1);
        header.writeUInt16LE(1, at + 4);
        header.writeUInt16LE(32, at + 6);
        header.writeUInt32LE(png.length, at + 8);
        header.writeUInt32LE(offset, at + 12);
        offset += png.length;
    });
    return Buffer.concat([header, ...images.map(image => image.png)]);
}

const png = (svg, flat) => {
    const image = sharp(Buffer.from(svg));
    return (flat ? image.flatten({ background: flat }).removeAlpha() : image)
        .png({ compressionLevel: 9 })
        .toBuffer();
};

async function silhouetteOf(file, size, fill) {
    const inner = Math.round(size * fill);
    const image = await sharp(file).ensureAlpha().trim()
        .resize(inner, inner, { fit: 'contain', background: CLEAR })
        .png()
        .toBuffer();
    return sharp({
        create: { width: size, height: size, channels: 4, background: CLEAR }
    }).composite([{ input: await whiteOf(image, inner) }]).png().toBuffer();
}

function overHandMade(foreground, flat) {
    return {
        'adaptive-background.png': () => sharp({
            create: {
                width: 1024, height: 1024, channels: 3, background: flat
            }
        }).png().toBuffer(),
        'adaptive-monochrome.png': () => silhouetteOf(foreground, 1024, 0.5),
        'notification-icon.png': () => silhouetteOf(foreground, 96, 0.8)
    };
}

function mobileFiles({
    style, p, mark, flat, name, description, foreground
}) {
    const icon = size => () => png(
        iconSvg(style, p, mark.raster, { size }), flat
    );
    return {
        'icon.png': icon(1024),
        'appstore.png': icon(1024),
        'playstore.png': icon(512),
        'favicon.png': () => png(
            iconSvg(style, p, mark.raster, {
                size: 48, rounded: true, scale: SMALL[style]
            })
        ),
        'adaptive-icon.png': () => png(foregroundSvg(style, p, mark.raster)),
        'adaptive-background.png': () => png(backgroundSvg(style, p), flat),
        'adaptive-monochrome.png': () => png(
            silhouetteSvg(style, mark.raster, { fill: 0.4 })
        ),
        'notification-icon.png': () => png(
            silhouetteSvg(style, mark.raster, { size: 96, fill: 0.78 })
        ),
        'splash-icon.png': () => png(
            foregroundSvg(style, p, mark.raster, { size: 1200, scale: 1.2 })
        ),
        'feature-graphic.png': () => png(bannerSvg(style, p, mark.raster, {
            name, description, w: 1024, h: 500
        }), flat),
        ...(foreground && overHandMade(foreground, flat))
    };
}

function siteFiles({ style, p, mark, flat, name, description }) {
    const rounded = (size, scale = 1) => () => png(
        iconSvg(style, p, mark.raster, { size, rounded: true, scale })
    );
    return {
        'favicon.svg': () => iconSvg(style, p, mark.vector, {
            size: 64, rounded: true, scale: SMALL[style]
        }),
        'favicon.ico': async () => ico(await Promise.all(
            [16, 32, 48].map(async size => ({
                size, png: await rounded(size, SMALL[style])()
            }))
        )),
        'img/logo.svg': () => logoSvg(style, p, mark.vector, name),
        'img/og.png': () => png(bannerSvg(style, p, mark.raster, {
            name, description, w: 1200, h: 630
        }), flat),
        'img/apple-touch-icon.png': () => png(
            iconSvg(style, p, mark.raster, { size: 180 }), flat
        ),
        'img/icon-192.png': rounded(192),
        'img/icon-512.png': rounded(512),
        'img/icon-maskable-512.png': () => png(
            iconSvg(style, p, mark.raster, { size: 512, scale: 0.78 }), flat
        )
    };
}

function adminFiles({ style, p, mark }) {
    return {
        'logo.svg': () => iconSvg(style, p, mark.vector, {
            size: 64, rounded: true, scale: SMALL[style]
        })
    };
}

const PLACES = [
    {
        dir: details => `mobile/${details.slug}/assets`,
        when: details => details.components.mobile,
        files: mobileFiles
    },
    {
        dir: () => 'ui/site/public',
        when: details => details.components.site,
        files: siteFiles
    },
    {
        dir: () => 'ui/admin/public',
        when: details => details.components.adminUi,
        files: adminFiles
    }
];

const NAMES = PLACES.map(place => Object.keys(place.files({})));

export function brandFiles(details) {
    return PLACES.flatMap((place, i) => place.when(details)
        ? NAMES[i].map(name => `${place.dir(details)}/${name}`)
        : []);
}

export function brandSource(projectDir) {
    return BRAND_SOURCES
        .map(rel => path.join(projectDir, rel))
        .find(file => fs.existsSync(file)) ?? null;
}

async function drawInto(dir, files, only) {
    const written = [];
    for (const [name, make] of Object.entries(files)) {
        const file = path.join(dir, name);
        if (only && !only.includes(file)) {
            continue;
        }
        await fs.promises.mkdir(path.dirname(file), { recursive: true });
        await fs.promises.writeFile(file, await make());
        written.push(file);
    }
    return written;
}

async function context({
    name, description, primaryColor, style, mark, sourcePath
}) {
    const p = brandPalette(primaryColor);
    return {
        style,
        p,
        name,
        description: description ?? '',
        flat: FLAT[style](p),
        mark: await resolveMark({ name, mark, sourcePath })
    };
}

export async function generateBrand({
    projectDir, details, only, handMade = []
}) {
    const foreground = handMade.find(
        rel => rel.endsWith('/assets/adaptive-icon.png')
    );
    const drawing = await context({
        name: details.name,
        description: details.description,
        primaryColor: details.primaryColor,
        style: details.brandStyle,
        mark: details.brandMark,
        sourcePath: brandSource(projectDir)
    });
    drawing.foreground = foreground && path.join(projectDir, foreground);
    const wanted = only?.map(rel => path.join(projectDir, rel));
    const written = [];
    for (const place of PLACES.filter(each => each.when(details))) {
        written.push(...await drawInto(
            path.join(projectDir, place.dir(details)),
            place.files(drawing),
            wanted
        ));
    }
    return written.map(file => path.relative(projectDir, file));
}

export async function generateIcons({
    outDir, primaryColor, name, style = 'monogram', mark, sourcePath
}) {
    const drawing = await context({
        name, primaryColor, style, mark, sourcePath
    });
    return drawInto(outDir, mobileFiles(drawing));
}
