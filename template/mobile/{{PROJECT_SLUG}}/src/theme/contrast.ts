/**
 * WCAG 2.x contrast math, pure (no React) so `node --test` runs it.
 * colors.test.ts uses it to keep every skin readable.
 *
 * Thresholds (WCAG 2.2, 1.4.3 and 1.4.11):
 * - 4.5:1 for body text, captions and labels.
 * - 3:1 for large text (≥ 24px, or ≥ 18.5px bold) and for icons and
 *   the outline of controls (inputs, checkboxes, tab icons).
 *
 * Surfaces are not text, WCAG has no number for them. STEP is the
 * ratio the white card already had over the page in light mode
 * (1.08, about 3 L* units): the faintest step that reads as a
 * separate surface without a border. Below it (1.02 to 1.05) soft
 * cards and chips melted into the page.
 */

import type { ThemePalette } from './colors';

export const TEXT = 4.5;
export const LARGE = 3;
export const STEP = 1.08;

export interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
}

/** '#RGB', '#RRGGBB', '#RRGGBBAA' or 'rgba(r, g, b, a)'. */
export function parseColor(color: string): Rgba {
    const c = color.trim();
    const fn = c.match(/^rgba?\(([^)]+)\)$/i);
    if (fn) {
        const [r, g, b, a = '1'] = fn[1].split(',').map(s => s.trim());
        return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
    }
    let hex = c.replace(/^#/, '');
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

/** A translucent color painted over an opaque one. */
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

/**
 * Contrast of `fg` over `bg`, 1 to 21. Translucent colors are first
 * painted over `base` (the surface under a tint, e.g. the card under
 * primaryLight), then `fg` over the result.
 */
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
    // The opaque surface under a translucent `bg`.
    base: string;
    min: number;
}

/**
 * The pairs the screens draw: text tones on every surface, colored
 * and plain text on a tint, ink on solid fills, the hero inks on the
 * gradient, control outlines.
 */
export function palettePairs(p: ThemePalette): Pair[] {
    const pairs: Pair[] = [];
    const add = (
        name: string, fg: string, bg: string, min: number, base = bg
    ) => pairs.push({ name, fg, bg, base, min });
    const surfaces = {
        bg: p.bg, bgSoft: p.bgSoft, card: p.card, cardAlt: p.cardAlt
    };
    for (const [sName, s] of Object.entries(surfaces)) {
        // textMuted is a real caption tone (hints, counters,
        // placeholders, inactive tabs), so it gets the body threshold.
        for (const tone of ['text', 'textSec', 'textMuted'] as const) {
            add(`${tone} on ${sName}`, p[tone], s, TEXT);
        }
        add(`borderStrong on ${sName}`, p.borderStrong, s, LARGE);
    }
    // The ladder: page, soft surface (soft cards, chips, icon
    // buttons), track (progress, inputs, segmented). Each is drawn
    // straight on the ones before it and on the card.
    add('cardAlt on bg', p.cardAlt, p.bg, STEP);
    add('cardAlt on card', p.cardAlt, p.card, STEP);
    add('bgSoft on bg', p.bgSoft, p.bg, STEP);
    add('bgSoft on card', p.bgSoft, p.card, STEP);
    add('bgSoft on cardAlt', p.bgSoft, p.cardAlt, STEP);
    // Dividers inside a soft card.
    add('border on cardAlt', p.border, p.cardAlt, STEP);
    add('textMuted on tabBg', p.textMuted, p.tabBg, TEXT);
    add('primary on tabBg', p.primary, p.tabBg, TEXT);
    const colored = [
        ['primary', 'primaryLight'],
        ['accent', 'accentLight'],
        ['success', 'successLight'],
        ['warning', 'warningLight'],
        ['danger', 'dangerLight']
    ] as const;
    for (const [tone, tint] of colored) {
        // Badges and tiles put colored ink on the soft surfaces too.
        for (const s of ['cardAlt', 'bgSoft'] as const) {
            add(`${tone} on ${s}`, p[tone], p[s], TEXT);
        }
        for (const s of ['card', 'bg'] as const) {
            add(`${tone} on ${s}`, p[tone], p[s], TEXT);
            add(`${tone} on ${tint} over ${s}`, p[tone], p[tint], TEXT,
                p[s]);
        }
        // Tinted cards and badges carry plain text too.
        for (const ink of ['text', 'textSec'] as const) {
            add(`${ink} on ${tint} over card`, p[ink], p[tint], TEXT,
                p.card);
        }
    }
    // onPrimary is the ink on every solid fill: primary buttons, the
    // danger button, selected chips, check badges.
    for (const fill of [
        'primary', 'accent', 'success', 'warning', 'danger', 'textMuted'
    ] as const) {
        add(`onPrimary on ${fill}`, p.onPrimary, p[fill], TEXT);
    }
    // Hero cards and gradient buttons: onHero for text, onHeroSoft for
    // captions, onHero again inside a heroGlass tile.
    p.gradient.forEach((stop, i) => {
        add(`onHero on gradient[${i}]`, p.onHero, stop, TEXT);
        add(`onHeroSoft on gradient[${i}]`, p.onHeroSoft, stop, TEXT);
        add(`onHero on heroGlass over gradient[${i}]`, p.onHero,
            p.heroGlass, TEXT, stop);
    });
    // The white pill on a hero card (Button variant="light").
    add('gradient[0] on onHero', p.gradient[0], p.onHero, TEXT);
    return pairs;
}
