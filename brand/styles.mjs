import { loadFont, typeset, band, centred, draw, line } from './type.mjs';
import { drawGlyph } from './marks.mjs';

export const STYLES = ['monogram', 'tile', 'wordmark', 'serif'];

const SERIF = new Set(['serif']);
const fontOf = style => loadFont(SERIF.has(style) ? 'serif' : 'sans');

const n = v => Math.round(v * 100) / 100;

export function squircle(cx, cy, r, power = 5) {
    const points = [];
    for (let i = 0; i < 96; i++) {
        const a = i / 96 * Math.PI * 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        points.push(
            `${n(cx + r * Math.sign(cos) * Math.abs(cos) ** (2 / power))} `
            + `${n(cy + r * Math.sign(sin) * Math.abs(sin) ** (2 / power))}`
        );
    }
    return `M${points.join('L')}Z`;
}

const WEAK_ALONE = /^[fijlrt]$/i;

function markCase(style, text) {
    return style === 'wordmark' && !WEAK_ALONE.test(text)
        ? text.toLowerCase()
        : text.toUpperCase();
}

function drawText(style, text, { cx, cy, size, fill }) {
    const run = typeset(fontOf(style), markCase(style, text), {
        tracking: text.length > 1 ? -0.02 : 0
    });
    const [low, high] = band(run);
    const flat = !run.hasCaps && high === run.font.xHeight && low === 0;
    return centred(run, {
        cx,
        cy,
        height: size * (run.hasCaps ? 0.74 : flat ? 0.6 : 0.86),
        maxWidth: size * (text.length > 1 ? 0.94 : 1.3),
        fill
    });
}

export function drawMark(style, mark, at) {
    if (mark.kind === 'glyph') {
        return drawGlyph(mark.name, at);
    }
    if (mark.kind === 'image') {
        const href = at.fill === '#FFFFFF' && at.silhouette
            ? mark.white
            : mark.color;
        return `<image href="${href}" x="${n(at.cx - at.size / 2)}" `
            + `y="${n(at.cy - at.size / 2)}" width="${n(at.size)}" `
            + `height="${n(at.size)}"/>`;
    }
    return drawText(style, mark.text, at);
}

function gradient(id, p) {
    return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">`
        + `<stop offset="0" stop-color="${p.from}"/>`
        + `<stop offset="1" stop-color="${p.to}"/></linearGradient>`;
}

function glow(id, color, opacity) {
    return `<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5">`
        + `<stop offset="0" stop-color="${color}" `
        + `stop-opacity="${opacity}"/>`
        + `<stop offset="1" stop-color="${color}" stop-opacity="0"/>`
        + '</radialGradient>';
}

const BACKDROPS = {
    monogram: (p, w, h, id) => `<defs>${gradient(`${id}g`, p)}`
        + `${glow(`${id}l`, '#FFFFFF', 0.2)}`
        + `${glow(`${id}d`, '#000000', 0.12)}</defs>`
        + `<rect width="${w}" height="${h}" fill="url(#${id}g)"/>`
        + `<ellipse cx="${n(w * 0.16)}" cy="${n(h * 0.06)}" `
        + `rx="${n(w * 0.72)}" ry="${n(h * 0.72)}" fill="url(#${id}l)"/>`
        + `<ellipse cx="${n(w * 0.94)}" cy="${n(h * 1.04)}" `
        + `rx="${n(w * 0.7)}" ry="${n(h * 0.7)}" fill="url(#${id}d)"/>`,
    tile: (p, w, h, id) => `<defs>${glow(`${id}l`, p.primary, 0.16)}</defs>`
        + `<rect width="${w}" height="${h}" fill="${p.tint}"/>`
        + `<ellipse cx="${n(w * 0.5)}" cy="${n(h * 1.02)}" `
        + `rx="${n(w * 0.8)}" ry="${n(h * 0.62)}" fill="url(#${id}l)"/>`,
    wordmark: (p, w, h, id) => `<defs>${glow(`${id}l`, p.primary, 0.5)}`
        + `</defs><rect width="${w}" height="${h}" fill="${p.ink}"/>`
        + `<ellipse cx="${n(w * 0.82)}" cy="${n(h * 1.08)}" `
        + `rx="${n(w * 0.78)}" ry="${n(h * 0.7)}" fill="url(#${id}l)"/>`,
    serif: (p, w, h) => `<rect width="${w}" height="${h}" fill="${p.paper}"/>`
};

export const FLAT = {
    monogram: p => p.primary,
    tile: p => p.tint,
    wordmark: p => p.ink,
    serif: p => p.paper
};

const TEXT_ON = {
    monogram: p => ({ name: p.onPrimary, sub: p.onPrimary, subOpacity: 0.84 }),
    tile: p => ({ name: p.ink, sub: p.ink, subOpacity: 0.66 }),
    wordmark: p => ({ name: '#FFFFFF', sub: '#FFFFFF', subOpacity: 0.7 }),
    serif: p => ({ name: p.ink, sub: p.ink, subOpacity: 0.68 })
};

const GHOST = { monogram: 0.1, tile: 0.09, wordmark: 0.06, serif: 0.07 };

export function backdrop(style, p, w, h, id = 'b') {
    return BACKDROPS[style](p, w, h, id);
}

function dotted(style, p, mark, { cx, cy, s }) {
    const font = fontOf(style);
    const run = typeset(font, markCase(style, mark.text), {
        tracking: -0.02
    });
    const [low, high] = band(run);
    const flat = high === font.xHeight && low === 0;
    const dot = font.xHeight * 0.3;
    const gap = font.unitsPerEm * 0.07;
    const width = run.x1 - run.x0 + gap + dot;
    const scale = Math.min(
        s * (flat ? 0.34 : 0.46) / (high - low), s * 0.58 / width
    );
    const left = cx - width * scale / 2;
    const baseline = cy + (low + high) / 2 * scale;
    return draw(run, {
        x: left - run.x0 * scale, baseline, scale, fill: '#FFFFFF'
    }) + `<circle cx="${n(left + (width - dot / 2) * scale)}" `
        + `cy="${n(baseline - dot / 2 * scale)}" `
        + `r="${n(dot / 2 * scale)}" fill="${p.bright}"/>`;
}

const ARTS = {
    monogram: (p, mark, { cx, cy, s }) => drawMark('monogram', mark, {
        cx, cy, size: s * 0.58, fill: p.onPrimary
    }),
    tile: (p, mark, { cx, cy, s, id }) => {
        const r = s * 0.325;
        return `<defs>${gradient(`${id}t`, p)}`
            + `<filter id="${id}s" x="-40%" y="-40%" width="180%" `
            + 'height="180%"><feDropShadow dx="0" '
            + `dy="${n(s * 0.03)}" stdDeviation="${n(s * 0.035)}" `
            + `flood-color="${p.to}" flood-opacity="0.38"/></filter></defs>`
            + `<path d="${squircle(cx, cy, r)}" fill="url(#${id}t)" `
            + `filter="url(#${id}s)"/>`
            + drawMark('tile', mark, {
                cx, cy, size: s * 0.38, fill: p.onPrimary
            });
    },
    wordmark: (p, mark, at) => mark.kind === 'text'
        ? dotted('wordmark', p, mark, at)
        : drawMark('wordmark', mark, {
            cx: at.cx, cy: at.cy, size: at.s * 0.52, fill: p.bright
        }),
    serif: (p, mark, { cx, cy, s }) => `<circle cx="${n(cx)}" `
        + `cy="${n(cy)}" r="${n(s * 0.345)}" fill="none" `
        + `stroke="${p.deep}" stroke-width="${n(s * 0.012)}"/>`
        + drawMark('serif', mark, {
            cx, cy, size: s * 0.42, fill: p.deep
        })
};

export function art(style, p, mark, at) {
    return ARTS[style](p, mark, { id: 'a', ...at });
}

function svg(w, h, body, { width = w, height = h } = {}) {
    return '<svg xmlns="http://www.w3.org/2000/svg" '
        + `width="${width}" height="${height}" `
        + `viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
}

export function iconSvg(
    style, p, mark, { size = 1024, rounded = false, scale = 1 } = {}
) {
    const body = backdrop(style, p, 1024, 1024)
        + art(style, p, mark, { cx: 512, cy: 512, s: 1024 * scale });
    if (!rounded) {
        return svg(1024, 1024, body, { width: size, height: size });
    }
    return svg(
        1024, 1024,
        `<clipPath id="c"><path d="${squircle(512, 512, 512)}"/></clipPath>`
        + `<g clip-path="url(#c)">${body}</g>`,
        { width: size, height: size }
    );
}

export const SMALL = { monogram: 1.12, tile: 1.36, wordmark: 1.15, serif: 1.3 };
const SAFE = { monogram: 0.8, tile: 0.7, wordmark: 0.8, serif: 0.8 };

export function foregroundSvg(
    style, p, mark, { size = 1024, scale = SAFE[style] } = {}
) {
    return svg(
        1024, 1024,
        art(style, p, mark, { cx: 512, cy: 512, s: 1024 * scale }),
        { width: size, height: size }
    );
}

export function backgroundSvg(style, p, { size = 1024 } = {}) {
    return svg(1024, 1024, backdrop(style, p, 1024, 1024), {
        width: size, height: size
    });
}

export function silhouetteSvg(style, mark, { size = 1024, fill = 0.5 } = {}) {
    const at = { cx: 512, cy: 512, s: 1024 * fill / 0.58 };
    const body = mark.kind === 'text' && style === 'wordmark'
        ? dotted(style, { bright: '#FFFFFF' }, mark, at)
        : drawMark(style, mark, {
            cx: 512, cy: 512, size: 1024 * fill, fill: '#FFFFFF',
            silhouette: true
        });
    return svg(1024, 1024, body, { width: size, height: size });
}

function wrap(font, text, height, maxWidth, maxLines) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const scale = height / font.capHeight;
    const fits = some => {
        const run = typeset(font, some.join(' '));
        return (run.x1 - run.x0) * scale <= maxWidth;
    };
    const lines = [];
    let current = [];
    for (const word of words) {
        if (current.length && !fits([...current, word])) {
            lines.push(current);
            current = [];
        }
        current.push(word);
    }
    if (current.length) {
        lines.push(current);
    }
    const kept = lines.slice(0, maxLines).map(l => l.join(' '));
    if (lines.length > maxLines) {
        kept[maxLines - 1] = kept[maxLines - 1].replace(/[.,;:]?$/, '…');
    }
    return kept;
}

function chip(style, p, mark, { x, y, side, id }) {
    const k = side / 1024;
    return `<defs><clipPath id="${id}c"><path d="${squircle(512, 512, 512)}"/>`
        + `</clipPath><filter id="${id}f" x="-40%" y="-40%" width="180%" `
        + 'height="180%"><feDropShadow dx="0" dy="22" stdDeviation="34" '
        + 'flood-color="#000000" flood-opacity="0.26"/></filter></defs>'
        + `<g transform="translate(${n(x)} ${n(y)}) `
        + `scale(${n(k * 1000) / 1000})">`
        + `<path d="${squircle(512, 512, 512)}" fill="${FLAT[style](p)}" `
        + `filter="url(#${id}f)"/><g clip-path="url(#${id}c)">`
        + backdrop(style, p, 1024, 1024, `${id}b`)
        + art(style, p, mark, { cx: 512, cy: 512, s: 1024, id: `${id}a` })
        + '</g>'
        + `<path d="${squircle(512, 512, 506)}" fill="none" `
        + 'stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="12"/></g>';
}

function nameRun(style, name) {
    const text = style === 'wordmark' ? name.toLowerCase() : name;
    return typeset(fontOf(style), text, { tracking: -0.015 });
}

function nameLine(style, p, name, { x, baseline, height, maxWidth, fill }) {
    const run = nameRun(style, name);
    const font = run.font;
    const natural = (run.x1 - run.x0) / font.capHeight * height;
    const size = natural > maxWidth ? height * maxWidth / natural : height;
    const drawn = line(run, { x, baseline, height: size, fill });
    if (style !== 'wordmark') {
        return drawn;
    }
    const r = font.xHeight * 0.15 * drawn.scale;
    return {
        ...drawn,
        svg: drawn.svg + `<circle cx="${n(x + drawn.width + r * 1.9)}" `
            + `cy="${n(baseline - r)}" r="${n(r)}" fill="${p.bright}"/>`,
        width: drawn.width + r * 2.9
    };
}

export function bannerSvg(style, p, mark, { name, description, w, h }) {
    const colors = TEXT_ON[style](p);
    const pad = h * 0.13;
    const side = h * 0.25;
    const text = loadFont('text');
    const room = w * 0.62;
    const nameHeight = h * 0.135;
    const subHeight = h * 0.047;
    const lines = description
        ? wrap(text, description, subHeight, room, 2)
        : [];
    const block = side + h * 0.11 + nameHeight
        + lines.length * subHeight * 2.05 + (lines.length ? h * 0.03 : 0);
    const top = (h - block) / 2;
    const nameBase = top + side + h * 0.11 + nameHeight;
    const title = nameLine(style, p, name, {
        x: pad, baseline: nameBase, height: nameHeight, maxWidth: room,
        fill: colors.name
    });
    const subs = lines.map((content, i) => line(typeset(text, content), {
        x: pad,
        baseline: nameBase + h * 0.045 + (i + 1) * subHeight * 2.05,
        height: subHeight,
        fill: colors.sub
    }).svg).join('');
    const faint = mark.kind === 'text'
        ? { ...mark, text: [...mark.text][0] }
        : mark;
    const ghost = `<g opacity="${GHOST[style]}">`
        + drawMark(style, faint, {
            cx: w - h * 0.33, cy: h * 0.55, size: h * 1.08,
            fill: style === 'tile' || style === 'serif'
                ? p.primary
                : colors.name,
            silhouette: true
        }) + '</g>';
    return svg(w, h, backdrop(style, p, w, h, 'k') + ghost
        + chip(style, p, mark, { x: pad, y: top, side, id: 'i' })
        + title.svg
        + `<g opacity="${colors.subOpacity}">${subs}</g>`);
}

export function logoSvg(style, p, mark, name) {
    const h = 64;
    if (style === 'wordmark') {
        const title = nameLine(style, p, name, {
            x: 2, baseline: 46, height: 30, maxWidth: 2000, fill: p.ink
        });
        return svg(Math.ceil(title.width + 6), h, title.svg);
    }
    const title = nameLine(style, p, name, {
        x: 78, baseline: 43, height: 24, maxWidth: 2000, fill: p.ink
    });
    const k = 60 / 1024;
    return svg(
        Math.ceil(78 + title.width + 4), h,
        `<clipPath id="c"><path d="${squircle(512, 512, 512)}"/></clipPath>`
        + `<g transform="translate(2 2) scale(${k.toFixed(5)})" `
        + 'clip-path="url(#c)">'
        + backdrop(style, p, 1024, 1024)
        + art(style, p, mark, { cx: 512, cy: 512, s: 1024 * SMALL[style] })
        + `</g>${title.svg}`
    );
}
