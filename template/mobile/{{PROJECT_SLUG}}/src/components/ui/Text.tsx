import { Platform, Text, TextProps, TextStyle } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import type { ThemePalette } from '@/theme/colors';

export type TextVariant = 'display' | 'title' | 'h2' | 'h3' | 'body'
    | 'bodyStrong' | 'small' | 'caption' | 'label' | 'mono';

const VARIANTS: Record<TextVariant, TextStyle> = {
    // Explicit line heights so wrapped headings keep their rhythm and
    // accents (É, Ç) are not clipped at the top.
    display: {
        fontSize: 34,
        lineHeight: 41,
        fontWeight: '800',
        letterSpacing: -0.6
    },
    title: {
        fontSize: 28,
        lineHeight: 35,
        fontWeight: '800',
        letterSpacing: -0.3
    },
    h2: {
        fontSize: 21,
        lineHeight: 28,
        fontWeight: '700',
        letterSpacing: -0.2
    },
    h3: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
    // Reading text: generous line height, no tracking, so long
    // paragraphs are easy on the eyes.
    body: { fontSize: 16, lineHeight: 24, letterSpacing: 0 },
    bodyStrong: {
        fontSize: 16,
        lineHeight: 24,
        fontWeight: '600',
        letterSpacing: 0
    },
    small: { fontSize: 14, lineHeight: 21, letterSpacing: 0 },
    caption: { fontSize: 12, lineHeight: 17 },
    // Uppercase section labels.
    label: {
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '700',
        letterSpacing: 1,
        textTransform: 'uppercase'
    },
    mono: {
        fontSize: 13,
        lineHeight: 20,
        fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' })
    }
};

type Tone = 'text' | 'textSec' | 'textMuted' | 'primary' | 'accent'
    | 'onPrimary' | 'onHero' | 'onHeroSoft' | 'success' | 'warning'
    | 'danger';

interface Props extends TextProps {
    variant?: TextVariant;
    tone?: Tone;
    color?: string;
    center?: boolean;
}

function defaultTone(v: TextVariant): Tone {
    return v === 'caption' || v === 'label' ? 'textSec' : 'text';
}

/** Every text in the app: `<T variant="h2">`, colors from the theme. */
export default function T({
    variant = 'body',
    tone,
    color,
    center,
    style,
    ...rest
}: Props) {
    const { colors } = useTheme();
    const key = (tone ?? defaultTone(variant)) as keyof ThemePalette;
    return (
        <Text
            {...rest}
            style={[
                VARIANTS[variant],
                { color: color ?? (colors[key] as string) },
                center && { textAlign: 'center' },
                style
            ]}
        />
    );
}
