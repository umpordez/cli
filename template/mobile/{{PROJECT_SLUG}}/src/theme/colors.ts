/**
 * Skins: each one is a light and a dark palette. The user picks a skin
 * and a mode (light, dark or follow the system) in Settings. Screens
 * only read `useTheme().colors`; never hardcode a color.
 *
 * The first skin comes from the project's color: umpordez-cli fits its
 * tones to these surfaces (mobileTones in template-variables.mjs).
 * Semantic colors (success, warning, danger) keep their meaning in
 * every skin. `onPrimary` is the ink on any solid fill: primary,
 * accent, success, warning, danger.
 *
 * Readability is tested: colors.test.ts checks every skin and mode
 * against WCAG 2.2 (4.5:1 text, 3:1 icons and control outlines). Tune
 * lightness and saturation, never the hue, until it passes.
 */

export interface ThemePalette {
    bg: string;
    bgSoft: string;
    card: string;
    cardAlt: string;
    primary: string;
    primaryLight: string;
    onPrimary: string;
    // Ink on the gradient (hero cards, gradient buttons): white in
    // every skin and mode, the stops are deep.
    onHero: string;
    // Secondary text on the gradient. Not on heroGlass: too faint.
    onHeroSoft: string;
    // Translucent white on the gradient: stat tiles, icon badges,
    // pills, progress tracks. Text on it is onHero.
    heroGlass: string;
    // Second brand color: highlights, secondary actions.
    accent: string;
    accentLight: string;
    text: string;
    textSec: string;
    textMuted: string;
    // Dividers and card outlines: decorative, low contrast on purpose.
    border: string;
    // Outlines that identify a control (inputs, unchecked boxes):
    // at least 3:1 on every surface.
    borderStrong: string;
    tabBg: string;
    tabBorder: string;
    success: string;
    successLight: string;
    warning: string;
    warningLight: string;
    danger: string;
    dangerLight: string;
    // Hero cards and gradient buttons.
    gradient: [string, string];
    // The dim layer behind sheets and dialogs.
    scrim: string;
    statusBar: 'light-content' | 'dark-content';
}

export type SkinId = 'brand' | 'violet' | 'mint' | 'sunset' | 'rose';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface Skin {
    id: SkinId;
    name: string;
    light: ThemePalette;
    dark: ThemePalette;
}

// Tints (primaryLight, successLight…) are the tone itself at a low
// alpha, so colored text on its own tint keeps the same hue.
export function tint(hex: string, alpha: number): string {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${alpha})`;
}

// The same in every skin and mode: the gradient is always deep and
// the scrim always dims.
const SHARED = {
    onHero: '#FFFFFF',
    onHeroSoft: 'rgba(255, 255, 255, 0.85)',
    heroGlass: 'rgba(255, 255, 255, 0.16)',
    scrim: 'rgba(8, 6, 16, 0.55)'
};

// Light: deep enough to read as text on white and on their own tint
// (amber needs a dark amber), and to carry white text when solid.
const SEMANTIC_LIGHT = {
    success: '#0E7139',
    warning: '#975204',
    danger: '#C42020'
};

// Dark: soft, desaturated pastels; dark ink on them when solid.
const SEMANTIC_DARK = {
    success: '#4ADE80',
    warning: '#FBBF24',
    danger: '#F87171'
};

interface Tones {
    primary: string;
    accent: string;
    gradient: [string, string];
}

// A ladder, each rung a visible step (STEP in contrast.ts) from the
// ones it is drawn on. Light goes down from the page: bg, cardAlt
// (soft cards, chips, icon buttons), bgSoft (tracks, inputs); the
// card is white above them. Dark lifts: bg, bgSoft, card, cardAlt.
interface Surfaces {
    bg: string;
    bgSoft: string;
    card: string;
    cardAlt: string;
    text: string;
    textSec: string;
    textMuted: string;
    border: string;
    borderStrong: string;
}

function semantic(c: typeof SEMANTIC_LIGHT, alpha: number) {
    return {
        ...c,
        successLight: tint(c.success, alpha),
        warningLight: tint(c.warning, alpha),
        dangerLight: tint(c.danger, alpha)
    };
}

function light(t: Tones, s: Surfaces): ThemePalette {
    return {
        ...s,
        ...SHARED,
        ...semantic(SEMANTIC_LIGHT, 0.1),
        primary: t.primary,
        primaryLight: tint(t.primary, 0.1),
        onPrimary: '#FFFFFF',
        accent: t.accent,
        accentLight: tint(t.accent, 0.1),
        tabBg: s.card,
        tabBorder: s.border,
        gradient: t.gradient,
        statusBar: 'dark-content'
    };
}

function dark(t: Tones, s: Surfaces, onPrimary: string): ThemePalette {
    return {
        ...s,
        ...SHARED,
        ...semantic(SEMANTIC_DARK, 0.14),
        primary: t.primary,
        primaryLight: tint(t.primary, 0.16),
        onPrimary,
        accent: t.accent,
        accentLight: tint(t.accent, 0.14),
        tabBg: s.bgSoft,
        tabBorder: s.border,
        gradient: t.gradient,
        statusBar: 'light-content'
    };
}

// Gradients carry white text (also at 85% for captions, and at 100%
// on a heroGlass tile), so every stop is deep enough for 4.5:1 under
// all three.

// ── brand — the project's color, on neutral surfaces ──────────────
const BRAND: Skin = {
    id: 'brand',
    name: '{{PROJECT_NAME}}',
    light: light({
        primary: '{{BRAND_PRIMARY}}',
        accent: '{{ACCENT_COLOR}}',
        gradient: ['{{GRADIENT_START}}', '{{GRADIENT_END}}']
    }, {
        bg: '#F5F6F8',
        bgSoft: '#E0E3E7',
        card: '#FFFFFF',
        cardAlt: '#EBEDF0',
        text: '#0E1116',
        textSec: '#444B55',
        textMuted: '#5C636D',
        border: '#DEE2E7',
        borderStrong: '#757D88'
    }),
    dark: dark({
        primary: '{{PRIMARY_COLOR_DARK}}',
        accent: '{{ACCENT_COLOR_DARK}}',
        gradient: ['{{GRADIENT_START}}', '{{GRADIENT_END}}']
    }, {
        bg: '#0C0E11',
        bgSoft: '#15181C',
        card: '#1C2026',
        cardAlt: '#22272E',
        text: '#E1E4E8',
        textSec: '#ADB3BC',
        textMuted: '#8B929C',
        border: '#2A3038',
        borderStrong: '#6B7380'
    }, '#0B0D0F')
};

// ── violet — electric violet + cyan ───────────────────────────────
const VIOLET: Skin = {
    id: 'violet',
    name: 'Violet',
    light: light({
        primary: '#6142F0',
        accent: '#066F89',
        gradient: ['#5C3CF0', '#8331D4']
    }, {
        bg: '#F6F5FB',
        bgSoft: '#E4E2EE',
        card: '#FFFFFF',
        cardAlt: '#EDEBF6',
        text: '#16131F',
        textSec: '#48435C',
        textMuted: '#65617D',
        border: '#E2DFEE',
        borderStrong: '#827D9A'
    }),
    dark: dark({
        primary: '#A693FF',
        accent: '#5CD5EA',
        gradient: ['#5539E0', '#8530C8']
    }, {
        bg: '#0F0D17',
        bgSoft: '#1A1725',
        card: '#221E30',
        cardAlt: '#29243A',
        text: '#E2E0EA',
        textSec: '#B2ACC6',
        textMuted: '#918BA5',
        border: '#302A46',
        borderStrong: '#746D8B'
    }, '#120D24')
};

// ── mint — fresh green ────────────────────────────────────────────
const MINT: Skin = {
    id: 'mint',
    name: 'Mint',
    light: light({
        primary: '#0A7350',
        accent: '#7333E0',
        gradient: ['#096B4B', '#0A6960']
    }, {
        bg: '#F3F7F5',
        bgSoft: '#DDE5E1',
        card: '#FFFFFF',
        cardAlt: '#E7EEEA',
        text: '#0F1A15',
        textSec: '#40514A',
        textMuted: '#5A6861',
        border: '#D9E4DE',
        borderStrong: '#71857B'
    }),
    dark: dark({
        primary: '#4ED8A6',
        accent: '#C4B5FD',
        gradient: ['#046B4B', '#0E6861']
    }, {
        bg: '#0A100D',
        bgSoft: '#131B17',
        card: '#19241F',
        cardAlt: '#1E2C26',
        text: '#D8E4DE',
        textSec: '#A5BAAE',
        textMuted: '#7E9689',
        border: '#23332B',
        borderStrong: '#64776D'
    }, '#04140D')
};

// ── sunset — ember orange + violet ────────────────────────────────
const SUNSET: Skin = {
    id: 'sunset',
    name: 'Sunset',
    light: light({
        primary: '#B03A12',
        accent: '#6D38D8',
        gradient: ['#A83A12', '#8A4A06']
    }, {
        bg: '#FBF6F2',
        bgSoft: '#EAE1DA',
        card: '#FFFFFF',
        cardAlt: '#F3EAE4',
        text: '#1F1511',
        textSec: '#5A4840',
        textMuted: '#72615A',
        border: '#ECDFD6',
        borderStrong: '#927D72'
    }),
    dark: dark({
        primary: '#FF9A70',
        accent: '#C4B5FD',
        gradient: ['#A83A12', '#8A4A06']
    }, {
        bg: '#140C08',
        bgSoft: '#21150E',
        card: '#2C1D15',
        cardAlt: '#37251B',
        text: '#EADFD9',
        textSec: '#C7B3A8',
        textMuted: '#A28D82',
        border: '#442F23',
        borderStrong: '#846F64'
    }, '#1C0C05')
};

// ── rose — pink + violet ──────────────────────────────────────────
const ROSE: Skin = {
    id: 'rose',
    name: 'Rose',
    light: light({
        primary: '#BA255D',
        accent: '#5F38F0',
        gradient: ['#C11C53', '#7D2EE7']
    }, {
        bg: '#FAF4F6',
        bgSoft: '#EAE0E4',
        card: '#FFFFFF',
        cardAlt: '#F3E9ED',
        text: '#211419',
        textSec: '#59454E',
        textMuted: '#725F68',
        border: '#ECDCE2',
        borderStrong: '#927A86'
    }),
    dark: dark({
        primary: '#FF86B3',
        accent: '#A693FF',
        gradient: ['#B5245A', '#7535DF']
    }, {
        bg: '#160D11',
        bgSoft: '#21161B',
        card: '#2B1D23',
        cardAlt: '#35232B',
        text: '#E8DCE1',
        textSec: '#C6AFB9',
        textMuted: '#A08A94',
        border: '#3E2A33',
        borderStrong: '#826C77'
    }, '#1E0811')
};

export const SKINS: Skin[] = [BRAND, VIOLET, MINT, SUNSET, ROSE];

export function getSkin(id: string | null): Skin {
    return SKINS.find(s => s.id === id) ?? BRAND;
}
