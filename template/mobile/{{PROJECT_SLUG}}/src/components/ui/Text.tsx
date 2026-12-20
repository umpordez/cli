import { Text, TextProps, TextStyle } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

export type TextVariant = 'title' | 'h2' | 'h3' | 'body' | 'bodyStrong'
    | 'small' | 'caption' | 'label';

const VARIANTS: Record<TextVariant, TextStyle> = {
    title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
    h2: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3 },
    h3: { fontSize: 17, fontWeight: '700' },
    body: { fontSize: 16, lineHeight: 23 },
    bodyStrong: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
    small: { fontSize: 14, lineHeight: 20 },
    caption: { fontSize: 12, lineHeight: 16 },
    // Uppercase section labels.
    label: {
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1,
        textTransform: 'uppercase'
    }
};

type Tone = 'text' | 'textSec' | 'textMuted' | 'primary' | 'accent'
    | 'onPrimary' | 'success' | 'warning' | 'danger';

interface Props extends TextProps {
    variant?: TextVariant;
    tone?: Tone;
    center?: boolean;
}

/** Every text in the app: `<T variant="h2">`, colors from the theme. */
export default function T({
    variant = 'body',
    tone,
    center,
    style,
    ...rest
}: Props) {
    const { colors } = useTheme();
    const quiet = variant === 'caption' || variant === 'label';
    return (
        <Text
            {...rest}
            style={[
                VARIANTS[variant],
                { color: colors[tone ?? (quiet ? 'textSec' : 'text')] },
                center && { textAlign: 'center' },
                style
            ]}
        />
    );
}
