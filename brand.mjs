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

async function imageMark(file) {
    const clear = { r: 0, g: 0, b: 0, alpha: 0 };
    const source = await fs.promises.readFile(file);
    const drawn = await sharp(source, { density: 300 }).ensureAlpha()
        .png().toBuffer();
    const corner = await sharp(drawn)
        .extract({ left: 0, top: 0, width: 1, height: 1 })
        .raw().toBuffer();
    const color = await (corner[3] === 0 ? sharp(drawn).trim() : sharp(drawn))
        .resize(768, 768, { fit: 'contain', background: clear })
        .png()
        .toBuffer();
    const alpha = await sharp(color).ensureAlpha().extractChannel('alpha')
        .toBuffer();
    const white = await sharp({
        create: {
            width: 768, height: 768, channels: 3, background: '#FFFFFF'
        }
    }).joinChannel(alpha).png().toBuffer();
    const raster = {
        kind: 'image',
        color: dataUri('image/png', color),
        white: dataUri('image/png', white)
    };
    const vector = file.endsWith('.svg')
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
    const clear = { r: 0, g: 0, b: 0, alpha: 0 };
    const inner = Math.round(size * fill);
    const alpha = await sharp(file).ensureAlpha().trim()
        .resize(inner, inner, { fit: 'contain', background: clear })
        .extractChannel('alpha')
        .toBuffer();
    const white = await sharp({
        create: {
            width: inner, height: inner, channels: 3, background: '#FFFFFF'
        }
    }).joinChannel(alpha).png().toBuffer();
    return sharp({
        create: { width: size, height: size, channels: 4, background: clear }
    }).composite([{ input: white }]).png().toBuffer();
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
