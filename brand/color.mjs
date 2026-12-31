const INK = '#0E1116';
const PAPER = '#F6F1E7';

function toLinear(v) {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function fromLinear(v) {
    const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, c)) * 255);
}

export const asHexColor = text => `#${text.replace('#', '')}`;

export function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [0, 2, 4].map(at => parseInt(clean.slice(at, at + 2), 16));
}

export function rgbToHex(rgb) {
    return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}

function toOklch(hex) {
    const [r, g, b] = hexToRgb(hex).map(toLinear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return {
        l: L,
        c: Math.hypot(A, B),
        h: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360
    };
}

function oklchToLinear({ l: L, c, h }) {
    const A = c * Math.cos(h * Math.PI / 180);
    const B = c * Math.sin(h * Math.PI / 180);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
}

const inGamut = rgb => rgb.every(v => v >= -0.0005 && v <= 1.0005);

function oklch(l, c, h) {
    const color = { l: Math.min(1, Math.max(0, l)), c, h: (h + 360) % 360 };
    while (color.c > 0 && !inGamut(oklchToLinear(color))) {
        color.c = Math.max(0, color.c - 0.004);
    }
    return rgbToHex(oklchToLinear(color).map(fromLinear));
}

function luminance(hex) {
    const [r, g, b] = hexToRgb(hex).map(toLinear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

export function brandPalette(primary) {
    const { l, c, h } = toOklch(primary);
    const from = oklch(Math.min(l + 0.08, 0.84), c * 1.02, h + 10);
    const to = oklch(Math.max(l - 0.12, 0.22), c * 1.04, h - 8);
    const onPrimary = contrast('#FFFFFF', primary) >= 2.6 ? '#FFFFFF' : INK;
    return {
        primary,
        from,
        to,
        onPrimary,
        ink: INK,
        paper: PAPER,
        tint: oklch(0.965, Math.min(c, 0.025), h),
        bright: oklch(Math.max(l, 0.74), Math.max(c, 0.12), h),
        deep: oklch(Math.min(l, 0.46), c, h),
        muted: oklch(0.72, 0.02, h)
    };
}
