function star() {
    const points = [];
    for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 4.5 : 9.6;
        const a = Math.PI * (i / 5 - 0.5);
        points.push(
            `${(12 + r * Math.cos(a)).toFixed(2)} `
            + `${(12.6 + r * Math.sin(a)).toFixed(2)}`
        );
    }
    return `M${points.join('L')}Z`;
}

export const GLYPHS = {
    spark: {
        d: 'M12 1.5C12.9 7.6 16.4 11.1 22.5 12C16.4 12.9 12.9 16.4 12 '
            + '22.5C11.1 16.4 7.6 12.9 1.5 12C7.6 11.1 11.1 7.6 12 1.5Z',
        box: [1.5, 1.5, 22.5, 22.5]
    },
    bolt: {
        d: 'M13.6 2L5 13.2a.9.9 0 0 0 .7 1.4h4.9l-1.3 6.9a.5.5 0 0 0 '
            + '.9.4L19 10.8a.9.9 0 0 0-.7-1.4h-4.9l1.1-7a.5.5 0 0 0-.9-.4Z',
        box: [4.8, 1.8, 19.2, 22.2]
    },
    check: {
        d: 'M5 12.8l4.6 4.6L19 7.6',
        stroke: 3.4,
        box: [3.3, 5.9, 20.7, 19.1]
    },
    wave: {
        d: 'M3.2 12c1.9-5.2 3.9-5.2 5.8 0s3.9 5.2 5.8 0 3.9-5.2 5.8 0',
        stroke: 3.2,
        box: [1.6, 6.5, 22.4, 17.5]
    },
    heart: {
        d: 'M12 20.6C5.6 16.1 2.5 12.5 2.5 8.7c0-2.9 2.3-5.2 5.1-5.2 '
            + '1.7 0 3.3.8 4.4 2.2 1.1-1.4 2.7-2.2 4.4-2.2 2.8 0 5.1 2.3 '
            + '5.1 5.2 0 3.8-3.1 7.4-9.5 11.9Z',
        box: [2.5, 3.5, 21.5, 20.6]
    },
    play: {
        d: 'M7 4.7c0-1.3 1.4-2 2.5-1.4l11.3 7.3c1 .7 1 2.1 0 2.8L9.5 '
            + '20.7c-1.1.7-2.5-.1-2.5-1.4Z',
        box: [5.2, 3, 21.6, 21]
    },
    chat: {
        d: 'M6.5 3.5h11a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-5.2l-4.4 3.3a.6.6 '
            + '0 0 1-1-.5v-2.9A4 4 0 0 1 2.5 13.5v-6a4 4 0 0 1 4-4Z',
        box: [2.5, 3.5, 21.5, 21]
    },
    leaf: {
        d: 'M20.5 3.5C11 3 4.5 7.5 4.5 15c0 1.2.2 2.3.6 3.3C7.6 13.5 '
            + '11.5 10 16 8.2 11.8 11 8.6 14.8 7 19.6c.9.3 1.9.4 2.9.4 '
            + '7.2 0 11.2-6.6 10.6-16.5Z',
        box: [4.5, 3.4, 20.6, 20]
    },
    star: { d: star(), stroke: 1.8, filled: true, box: [2, 2.1, 22, 21.3] },
    moon: {
        d: 'M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a6.9 6.9 0 0 0 10.7 10.7Z',
        box: [3.3, 3.5, 20.5, 20.7]
    },
    drop: {
        d: 'M12 2.5c3.6 4.3 6.5 7.9 6.5 11.6a6.5 6.5 0 0 1-13 '
            + '0C5.5 10.4 8.4 6.8 12 2.5Z',
        box: [5.5, 2.5, 18.5, 20.6]
    },
    peak: {
        d: 'M3 19L9.2 7.6l3.9 6.6 2.4-3.4L21 19Z',
        stroke: 2,
        filled: true,
        box: [2, 6.6, 22, 20]
    },
    ring: {
        d: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z',
        stroke: 3.8,
        box: [2.6, 2.6, 21.4, 21.4]
    }
};

export const GLYPH_NAMES = Object.keys(GLYPHS);

export function drawGlyph(name, { cx, cy, size, fill }) {
    const glyph = GLYPHS[name];
    const [x0, y0, x1, y1] = glyph.box;
    const scale = size * 0.8 / Math.max(x1 - x0, y1 - y0);
    const paint = glyph.stroke
        ? `fill="${glyph.filled ? fill : 'none'}" stroke="${fill}" `
            + `stroke-width="${glyph.stroke}" stroke-linecap="round" `
            + 'stroke-linejoin="round"'
        : `fill="${fill}"`;
    const x = cx - (x0 + x1) / 2 * scale;
    const y = cy - (y0 + y1) / 2 * scale;
    return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) `
        + `scale(${scale.toFixed(4)})"><path ${paint} d="${glyph.d}"/></g>`;
}
