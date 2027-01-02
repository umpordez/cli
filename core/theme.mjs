import { contrast, hexToRgb, rgbToHex } from '../brand/color.mjs';

function hueOf({ r, g, b }, max, range) {
    if (max === r) {
        return ((g - b) / range + (g < b ? 6 : 0)) / 6;
    }
    if (max === g) {
        return ((b - r) / range + 2) / 6;
    }
    return ((r - g) / range + 4) / 6;
}

function hexToHsl(hex) {
    const [r, g, b] = hexToRgb(hex).map(value => value / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const range = max - min;
    const l = (max + min) / 2;
    if (!range) {
        return { h: 0, s: 0, l: Math.round(l * 1000) / 10 };
    }
    const s = l > 0.5 ? range / (2 - max - min) : range / (max + min);
    return {
        h: Math.round(hueOf({ r, g, b }, max, range) * 360 * 10) / 10,
        s: Math.round(s * 1000) / 10,
        l: Math.round(l * 1000) / 10
    };
}

function hsl(h, s, l) {
    return `${h} ${s}% ${l}%`;
}

function hslToHex(h, s, l) {
    const a = s / 100 * Math.min(l / 100, 1 - l / 100);
    return rgbToHex([0, 8, 4].map(n => {
        const k = (n + h / 30) % 12;
        const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(c * 255);
    })).toUpperCase();
}

function over(top, alpha, under) {
    const below = hexToRgb(under);
    return rgbToHex(hexToRgb(top).map(
        (value, i) => Math.round(value * alpha + below[i] * (1 - alpha))
    ));
}

const BRAND_LIGHT = {
    surfaces: ['#FFFFFF', '#F5F6F8', '#EBEDF0', '#E0E3E7'],
    ink: '#FFFFFF',
    tint: 0.1
};
const BRAND_DARK = {
    surfaces: ['#0C0E11', '#15181C', '#1C2026', '#22272E'],
    ink: '#0B0D0F',
    tint: 0.16
};
const MIN_CONTRAST = 4.6;

function isReadableTone(hex, mode) {
    return contrast(mode.ink, hex) >= MIN_CONTRAST
        && mode.surfaces.every(s => contrast(hex, s) >= MIN_CONTRAST
            && contrast(hex, over(hex, mode.tint, s)) >= MIN_CONTRAST);
}

function isReadableHero(hex) {
    return contrast(over('#FFFFFF', 0.85, hex), hex) >= MIN_CONTRAST
        && contrast('#FFFFFF', over('#FFFFFF', 0.16, hex)) >= MIN_CONTRAST;
}

function fitLightness(h, s, from, step, isReadable) {
    let l = from;
    while (l > 0 && l < 100 && !isReadable(hslToHex(h, s, l))) {
        l += step;
    }
    return Math.max(0, Math.min(100, l));
}

function fit(h, s, from, step, isReadable) {
    return hslToHex(h, s, fitLightness(h, s, from, step, isReadable));
}

const readableOn = (surface, ink) => hex => contrast(ink, hex) >= MIN_CONTRAST
    && contrast(hex, over(hex, 0.1, surface)) >= MIN_CONTRAST;

export function mobileTones(hex) {
    const { h, s, l } = hexToHsl(hex);
    const light = c => isReadableTone(c, BRAND_LIGHT);
    const dark = c => isReadableTone(c, BRAND_DARK);
    const accentHue = (h + 310) % 360;
    const vivid = Math.max(s, 60);
    const endSat = s < 10 ? s : vivid;
    return {
        primary: light(hex.toUpperCase())
            ? hex.toUpperCase()
            : fit(h, s, Math.min(l, 60), -1, light),
        primaryDark: fit(h, s, Math.max(l, 62), 1, dark),
        accent: fit(accentHue, vivid, 45, -1, light),
        accentDark: fit(accentHue, vivid, 62, 1, dark),
        gradientStart: fit(h, s, Math.min(l, 45), -1, isReadableHero),
        gradientEnd: fit((h + 25) % 360, endSat, 45, -1, isReadableHero)
    };
}

export function generateThemeFromColor(hex) {
    const { h, s } = hexToHsl(hex);
    const inkLight = hslToHex(0, 0, 98);
    const inkDark = hslToHex(h, 10, 5);
    const onLight = readableOn('#FFFFFF', inkLight);
    const onDark = readableOn(hslToHex(h, 10, 3.9), inkDark);
    const primaryLight = hsl(h, s, fitLightness(h, s, 45, -1, onLight));
    const primaryDark = hsl(h, s, fitLightness(h, s, 55, 1, onDark));

    const light = {
        '--background': hsl(0, 0, 100),
        '--foreground': hsl(h, 10, 3.9),
        '--card': hsl(0, 0, 100),
        '--card-foreground': hsl(h, 10, 3.9),
        '--popover': hsl(0, 0, 100),
        '--popover-foreground': hsl(h, 10, 3.9),
        '--primary': primaryLight,
        '--primary-foreground': hsl(0, 0, 98),
        '--secondary': hsl(h, Math.min(s, 10), 95.9),
        '--secondary-foreground': hsl(h, 10, 10),
        '--muted': hsl(h, Math.min(s, 10), 95.9),
        '--muted-foreground': hsl(h, 5, 46.1),
        '--accent': hsl(h, Math.min(s, 10), 95.9),
        '--accent-foreground': hsl(h, 10, 10),
        '--destructive': hsl(0, 72.2, fitLightness(0, 72.2, 50, -1, onLight)),
        '--destructive-foreground': hsl(0, 0, 98),
        '--border': hsl(h, 10, 90),
        '--input': hsl(h, 10, 90),
        '--ring': primaryLight,
        '--radius': '0.5rem',
        '--sidebar-background': hsl(0, 0, 98),
        '--sidebar-foreground': hsl(h, 10, 26.1),
        '--sidebar-primary': hsl(h, s, 45),
        '--sidebar-primary-foreground': hsl(0, 0, 98),
        '--sidebar-accent': hsl(h, Math.min(s, 10), 95.9),
        '--sidebar-accent-foreground': hsl(h, 10, 10),
        '--sidebar-border': hsl(h, 13, 91),
        '--sidebar-ring': hsl(h, s, 50),
        '--chart-1': hsl(h, Math.min(s, 76), 61),
        '--chart-2': hsl((h + 160) % 360, 58, 39),
        '--chart-3': hsl((h + 185) % 360, 37, 24),
        '--chart-4': hsl((h + 30) % 360, 74, 66),
        '--chart-5': hsl((h + 15) % 360, 87, 67),
    };

    const dark = {
        '--background': hsl(h, 10, 3.9),
        '--foreground': hsl(0, 0, 98),
        '--card': hsl(h, 10, 3.9),
        '--card-foreground': hsl(0, 0, 98),
        '--popover': hsl(h, 10, 3.9),
        '--popover-foreground': hsl(0, 0, 98),
        '--primary': primaryDark,
        '--primary-foreground': hsl(h, 10, 5),
        '--secondary': hsl(h, 5, 15.9),
        '--secondary-foreground': hsl(0, 0, 98),
        '--muted': hsl(h, 5, 15.9),
        '--muted-foreground': hsl(h, 5, 64.9),
        '--accent': hsl(h, 5, 15.9),
        '--accent-foreground': hsl(0, 0, 98),
        '--destructive': hsl(0, 84.2, fitLightness(0, 84.2, 60, 1, onDark)),
        '--destructive-foreground': hsl(h, 10, 5),
        '--border': hsl(h, 5, 15.9),
        '--input': hsl(h, 5, 15.9),
        '--ring': primaryDark,
        '--sidebar-background': hsl(h, 10, 10),
        '--sidebar-foreground': hsl(h, 5, 95.9),
        '--sidebar-primary': hsl(h, s, 50),
        '--sidebar-primary-foreground': hsl(0, 0, 100),
        '--sidebar-accent': hsl(h, 5, 15.9),
        '--sidebar-accent-foreground': hsl(h, 5, 95.9),
        '--sidebar-border': hsl(h, 5, 15.9),
        '--sidebar-ring': hsl(h, s, 50),
        '--chart-1': hsl(h, Math.min(s, 70), 50),
        '--chart-2': hsl((h + 160) % 360, 60, 45),
        '--chart-3': hsl((h + 30) % 360, 80, 55),
        '--chart-4': hsl((h + 260) % 360, 65, 60),
        '--chart-5': hsl((h + 330) % 360, 75, 55),
    };

    return { light, dark };
}
