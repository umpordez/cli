import fs from 'node:fs';

const FONTS = new Map();

export function loadFont(name) {
    if (!FONTS.has(name)) {
        const file = new URL(`./fonts/${name}.json`, import.meta.url);
        FONTS.set(name, JSON.parse(fs.readFileSync(file, 'utf8')));
    }
    return FONTS.get(name);
}

export function withoutAccents(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '');
}

function glyphFor(font, ch) {
    return font.glyphs[ch] ?? font.glyphs[withoutAccents(ch)];
}

export function typeset(font, text, { tracking = 0 } = {}) {
    const glyphs = [];
    let pen = 0;
    let previous = '';
    for (const ch of text) {
        const glyph = glyphFor(font, ch);
        if (!glyph) {
            continue;
        }
        pen += font.kern[previous + ch] ?? 0;
        if (glyph.d) {
            glyphs.push({ ...glyph, x: pen });
        }
        pen += glyph.w + tracking * font.unitsPerEm;
        previous = ch;
    }
    const inked = glyphs.length
        ? glyphs
        : [{ x: 0, b: [0, 0, 0, 0], c: [0, 0] }];
    const areas = inked.map(g => (g.b[2] - g.b[0]) * (g.b[3] - g.b[1]) || 1);
    const total = areas.reduce((sum, a) => sum + a, 0);
    return {
        font,
        glyphs,
        x0: Math.min(...inked.map(g => g.x + g.b[0])),
        x1: Math.max(...inked.map(g => g.x + g.b[2])),
        y0: Math.min(...inked.map(g => g.b[1])),
        y1: Math.max(...inked.map(g => g.b[3])),
        centroid: inked.reduce(
            (sum, g, i) => sum + (g.x + g.c[0]) * areas[i], 0
        ) / total,
        hasCaps: /[A-Z0-9]/.test(withoutAccents(text))
    };
}

export function band(run) {
    if (run.hasCaps) {
        return [0, run.font.capHeight];
    }
    const tall = run.y1 > run.font.xHeight * 1.15;
    const deep = run.y0 < -run.font.xHeight * 0.15;
    if (tall === deep) {
        return [0, run.font.xHeight];
    }
    return [run.y0, run.y1];
}

const round = v => Math.round(v * 100) / 100;

export function draw(run, { x, baseline, scale, fill }) {
    const paths = run.glyphs.map(g => g.x === 0
        ? `<path d="${g.d}"/>`
        : `<path transform="translate(${g.x} 0)" d="${g.d}"/>`);
    return `<g fill="${fill}" transform="translate(${round(x)} `
        + `${round(baseline)}) scale(${round(scale * 1000) / 1000} `
        + `${-round(scale * 1000) / 1000})">${paths.join('')}</g>`;
}

function reach(run) {
    const [low, high] = band(run);
    const over = (run.y1 - high) / (high - low);
    return over > 0.12 ? [low, run.y1, 1.14] : [low, high, 1];
}

export function centred(
    run, { cx, cy, height, maxWidth, fill, optical = 0.3 }
) {
    const [low, high, grow] = reach(run);
    const width = run.x1 - run.x0;
    const scale = Math.min(
        height * grow / (high - low), maxWidth / width
    );
    const middle = (run.x0 + run.x1) / 2;
    const anchor = middle + (run.centroid - middle) * optical;
    return draw(run, {
        x: cx - anchor * scale,
        baseline: cy + (low + high) / 2 * scale,
        scale,
        fill
    });
}

export function line(run, { x, baseline, height, fill }) {
    const scale = height / run.font.capHeight;
    return {
        svg: draw(run, { x: x - run.x0 * scale, baseline, scale, fill }),
        width: (run.x1 - run.x0) * scale,
        scale
    };
}
