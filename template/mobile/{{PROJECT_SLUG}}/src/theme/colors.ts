/**
 * Skins: each one is a light and a dark palette. The user picks a skin
 * and a mode (light, dark or follow the system) in Settings. Screens
 * only read `useTheme().colors`; never hardcode a color.
 *
 * The first skin comes from the project's color (umpordez-cli derives
 * its tones in template-variables.mjs). Semantic colors (success,
 * warning, danger) mean the same in every skin. `onPrimary` is the
 * text color on top of `primary`.
 */

export interface ThemePalette {
    bg: string;
    bgSoft: string;
    card: string;
    cardAlt: string;
    primary: string;
    primaryLight: string;
    onPrimary: string;
    // Second brand color: highlights, secondary actions.
    accent: string;
    accentLight: string;
    text: string;
    textSec: string;
    textMuted: string;
    border: string;
    tabBg: string;
    tabBorder: string;
    success: string;
    successLight: string;
    warning: string;
    warningLight: string;
    danger: string;
    dangerLight: string;
    // Hero cards and big calls to action (with expo-linear-gradient).
    gradient: [string, string];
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

interface Tones {
    primary: string;
    onPrimary: string;
    accent: string;
    gradient: [string, string];
}

interface Surfaces {
    bg: string;
    bgSoft: string;
    card: string;
    cardAlt: string;
    text: string;
    textSec: string;
    textMuted: string;
    border: string;
}

/** '#2563EB', 0.1 → 'rgba(37, 99, 235, 0.1)' */
export function alpha(hex: string, opacity: number): string {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function light(t: Tones, s: Surfaces): ThemePalette {
    return {
        ...s,
        ...t,
        primaryLight: alpha(t.primary, 0.1),
        accentLight: alpha(t.accent, 0.12),
        success: '#12A150',
        successLight: alpha('#12A150', 0.12),
        warning: '#D97706',
        warningLight: alpha('#D97706', 0.12),
        danger: '#DC2626',
        dangerLight: alpha('#DC2626', 0.1),
        tabBg: s.card,
        tabBorder: s.border,
        statusBar: 'dark-content'
    };
}

function dark(t: Tones, s: Surfaces): ThemePalette {
    return {
        ...s,
        ...t,
        primaryLight: alpha(t.primary, 0.16),
        accentLight: alpha(t.accent, 0.16),
        success: '#4ADE80',
        successLight: alpha('#4ADE80', 0.14),
        warning: '#FBBF24',
        warningLight: alpha('#FBBF24', 0.14),
        danger: '#F87171',
        dangerLight: alpha('#F87171', 0.14),
        tabBg: s.bgSoft,
        tabBorder: s.border,
        statusBar: 'light-content'
    };
}

const BRAND: Skin = {
    id: 'brand',
    name: '{{PROJECT_NAME}}',
    light: light({
        primary: '{{PRIMARY_COLOR}}',
        onPrimary: '{{ON_PRIMARY}}',
        accent: '{{ACCENT_COLOR}}',
        gradient: ['{{PRIMARY_COLOR}}', '{{GRADIENT_END}}']
    }, {
        bg: '#F8F9FA',
        bgSoft: '#EFF1F3',
        card: '#FFFFFF',
        cardAlt: '#F2F4F6',
        text: '#0B0D0F',
        textSec: '#4A5260',
        textMuted: '#8A9099',
        border: '#E2E5E9'
    }),
    dark: dark({
        primary: '{{PRIMARY_COLOR_DARK}}',
        onPrimary: '{{ON_PRIMARY_DARK}}',
        accent: '{{ACCENT_COLOR_DARK}}',
        gradient: ['{{PRIMARY_COLOR}}', '{{GRADIENT_END}}']
    }, {
        bg: '#0B0D0F',
        bgSoft: '#12161A',
        card: '#171C21',
        cardAlt: '#1E242B',
        text: '#F0F2F5',
        textSec: '#A3AAB4',
        textMuted: '#6B7380',
        border: '#1E2530'
    })
};

const VIOLET: Skin = {
    id: 'violet',
    name: 'Violet',
    light: light({
        primary: '#6D4AFF',
        onPrimary: '#FFFFFF',
        accent: '#0891B2',
        gradient: ['#6D4AFF', '#B04BFF']
    }, {
        bg: '#F6F5FB',
        bgSoft: '#ECEAF6',
        card: '#FFFFFF',
        cardAlt: '#F1EFFA',
        text: '#16131F',
        textSec: '#4B4660',
        textMuted: '#8C88A0',
        border: '#E2DFEE'
    }),
    dark: dark({
        primary: '#A08BFF',
        onPrimary: '#120D24',
        accent: '#22D3EE',
        gradient: ['#5B3DF5', '#A43CF0']
    }, {
        bg: '#0C0A14',
        bgSoft: '#13101E',
        card: '#1A1628',
        cardAlt: '#221D33',
        text: '#F2F0FA',
        textSec: '#B3ADC9',
        textMuted: '#79738F',
        border: '#2A2440'
    })
};

const MINT: Skin = {
    id: 'mint',
    name: 'Mint',
    light: light({
        primary: '#0E9F6E',
        onPrimary: '#FFFFFF',
        accent: '#7C3AED',
        gradient: ['#0E9F6E', '#0D9488']
    }, {
        bg: '#F3F7F5',
        bgSoft: '#E6EEEA',
        card: '#FFFFFF',
        cardAlt: '#EEF5F1',
        text: '#0F1A15',
        textSec: '#43544C',
        textMuted: '#82928A',
        border: '#D9E4DE'
    }),
    dark: dark({
        primary: '#34D399',
        onPrimary: '#04140D',
        accent: '#C4B5FD',
        gradient: ['#059669', '#0F766E']
    }, {
        bg: '#070D0A',
        bgSoft: '#0D1511',
        card: '#121D18',
        cardAlt: '#182620',
        text: '#E8F5EE',
        textSec: '#A6BCB0',
        textMuted: '#6B8276',
        border: '#1F2F27'
    })
};

const SUNSET: Skin = {
    id: 'sunset',
    name: 'Sunset',
    light: light({
        primary: '#E4572E',
        onPrimary: '#FFFFFF',
        accent: '#7C3AED',
        gradient: ['#F0642F', '#F59E0B']
    }, {
        bg: '#FBF6F2',
        bgSoft: '#F3EAE3',
        card: '#FFFFFF',
        cardAlt: '#FAF1EB',
        text: '#1F1511',
        textSec: '#5C4A41',
        textMuted: '#9A8980',
        border: '#ECDFD6'
    }),
    dark: dark({
        primary: '#FF8A5C',
        onPrimary: '#1C0C05',
        accent: '#C4B5FD',
        gradient: ['#E2492A', '#D97706']
    }, {
        bg: '#120B08',
        bgSoft: '#1A110D',
        card: '#231813',
        cardAlt: '#2C1F18',
        text: '#F8EEE9',
        textSec: '#C7B3A8',
        textMuted: '#8A766B',
        border: '#3A2A21'
    })
};

const ROSE: Skin = {
    id: 'rose',
    name: 'Rose',
    light: light({
        primary: '#D62F6E',
        onPrimary: '#FFFFFF',
        accent: '#6D4AFF',
        gradient: ['#E2366F', '#9B4DFF']
    }, {
        bg: '#FAF4F6',
        bgSoft: '#F1E7EB',
        card: '#FFFFFF',
        cardAlt: '#F9EFF3',
        text: '#211419',
        textSec: '#5D4851',
        textMuted: '#9A8790',
        border: '#ECDCE2'
    }),
    dark: dark({
        primary: '#FF7BAC',
        onPrimary: '#1E0811',
        accent: '#A08BFF',
        gradient: ['#C42A63', '#7C3AED']
    }, {
        bg: '#130A0E',
        bgSoft: '#1B1015',
        card: '#24161C',
        cardAlt: '#2E1C24',
        text: '#F8ECF1',
        textSec: '#C8B1BB',
        textMuted: '#8C7680',
        border: '#3B2730'
    })
};

export const SKINS: Skin[] = [BRAND, VIOLET, MINT, SUNSET, ROSE];

export function getSkin(id: string | null): Skin {
    return SKINS.find(s => s.id === id) ?? BRAND;
}
