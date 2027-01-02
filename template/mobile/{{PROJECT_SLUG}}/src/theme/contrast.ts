import type { ThemePalette } from './colors';

export const MIN_TEXT_CONTRAST = 4.5;
export const MIN_LARGE_CONTRAST = 3;
export const MIN_STEP_CONTRAST = 1.08;

export interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
}

export function parseColor(color: string): Rgba {
    const c = color.trim();
    const [, channels] = c.match(/^rgba?\(([^)]+)\)$/i) ?? [];
    if (channels) {
        const [r, g, b, a = '1'] = channels.split(',').map(s => s.trim());
        return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
    }
    let hex = c.replace('#', '');
    if (hex.length === 3) {
        hex = hex.split('').map(h => h + h).join('');
    }
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
        throw new Error(`Not a color: ${color}`);
    }
    return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
    };
}

export function composite(top: string, under: string): Rgba {
    const t = parseColor(top);
    const u = parseColor(under);
    const mix = (x: number, y: number) => x * t.a + y * (1 - t.a);
    return { r: mix(t.r, u.r), g: mix(t.g, u.g), b: mix(t.b, u.b), a: 1 };
}

function channel(v: number): number {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(c: Rgba): number {
    return 0.2126 * channel(c.r) + 0.7152 * channel(c.g)
        + 0.0722 * channel(c.b);
}

export function contrast(fg: string, bg: string, base = '#FFFFFF'): number {
    const back = composite(bg, base);
    const backHex = toHex(back);
    const front = composite(fg, backHex);
    const a = luminance(front);
    const b = luminance(back);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function toHex(c: Rgba): string {
    const h = (v: number) => Math.round(v).toString(16).padStart(2, '0');
    return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

export interface Pair {
    name: string;
    fg: string;
    bg: string;
    base: string;
    min: number;
}

export function palettePairs(p: ThemePalette): Pair[] {
    const pairs: Pair[] = [];
    const add = (
        name: string, fg: string, bg: string, min: number, base = bg
    ) => pairs.push({ name, fg, bg, base, min });
    const surfaces = {
        bg: p.bg, bgSoft: p.bgSoft, card: p.card, cardAlt: p.cardAlt
    };
    for (const [sName, s] of Object.entries(surfaces)) {
        for (const tone of ['text', 'textSec', 'textMuted'] as const) {
            add(`${tone} on ${sName}`, p[tone], s, MIN_TEXT_CONTRAST);
        }
        add(`borderStrong on ${sName}`, p.borderStrong, s, MIN_LARGE_CONTRAST);
    }
    add('cardAlt on bg', p.cardAlt, p.bg, MIN_STEP_CONTRAST);
    add('cardAlt on card', p.cardAlt, p.card, MIN_STEP_CONTRAST);
    add('bgSoft on bg', p.bgSoft, p.bg, MIN_STEP_CONTRAST);
    add('bgSoft on card', p.bgSoft, p.card, MIN_STEP_CONTRAST);
    add('bgSoft on cardAlt', p.bgSoft, p.cardAlt, MIN_STEP_CONTRAST);
    add('border on cardAlt', p.border, p.cardAlt, MIN_STEP_CONTRAST);
    add('textMuted on tabBg', p.textMuted, p.tabBg, MIN_TEXT_CONTRAST);
    add('primary on tabBg', p.primary, p.tabBg, MIN_TEXT_CONTRAST);
    const colored = [
        ['primary', 'primaryLight'],
        ['accent', 'accentLight'],
        ['success', 'successLight'],
        ['warning', 'warningLight'],
        ['danger', 'dangerLight']
    ] as const;
    for (const [tone, tint] of colored) {
        for (const s of ['cardAlt', 'bgSoft'] as const) {
            add(`${tone} on ${s}`, p[tone], p[s], MIN_TEXT_CONTRAST);
        }
        for (const s of ['card', 'bg'] as const) {
            add(`${tone} on ${s}`, p[tone], p[s], MIN_TEXT_CONTRAST);
            add(
                `${tone} on ${tint} over ${s}`,
                p[tone], p[tint], MIN_TEXT_CONTRAST, p[s]
            );
        }
        for (const ink of ['text', 'textSec'] as const) {
            add(
                `${ink} on ${tint} over card`,
                p[ink], p[tint], MIN_TEXT_CONTRAST, p.card
            );
        }
    }
    for (const fill of [
        'primary', 'accent', 'success', 'warning', 'danger', 'textMuted'
    ] as const) {
        add(`onPrimary on ${fill}`, p.onPrimary, p[fill], MIN_TEXT_CONTRAST);
    }
    p.gradient.forEach((stop, i) => {
        add(`onHero on gradient[${i}]`, p.onHero, stop, MIN_TEXT_CONTRAST);
        add(
            `onHeroSoft on gradient[${i}]`, p.onHeroSoft, stop,
            MIN_TEXT_CONTRAST
        );
        add(`onHero on heroGlass over gradient[${i}]`, p.onHero,
            p.heroGlass, MIN_TEXT_CONTRAST, stop);
    });
    add('gradient[0] on onHero', p.gradient[0], p.onHero, MIN_TEXT_CONTRAST);
    return pairs;
}
