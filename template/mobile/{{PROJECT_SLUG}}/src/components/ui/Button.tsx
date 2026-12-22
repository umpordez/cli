import { ReactNode } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleProp,
    View,
    ViewStyle
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import T from './Text';

interface Props {
    title: string;
    onPress: () => void;
    variant?: 'primary' | 'gradient' | 'secondary' | 'ghost' | 'danger'
        | 'light';
    size?: 'sm' | 'md' | 'lg';
    icon?: ReactNode;
    loading?: boolean;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
    full?: boolean;
    // For e2e and screenshot flows (scripts/screenshots.flow.yaml).
    testID?: string;
    // Set by ButtonRow: the label stays on one line (a slightly smaller
    // font, shrinking a bit more only as a last resort) so a row never
    // shows "Tentar / de novo".
    oneLine?: boolean;
}

export const HEIGHT = { sm: 38, md: 48, lg: 56 };
export const PAD_X = { sm: 14, md: 20, lg: 24 };
// Label font size per size; md is a point smaller inside rows.
export const FONT = { sm: 14, md: 16, lg: 17 };
export const ROW_FONT = { sm: 14, md: 15, lg: 16 };
const PAD_Y = { sm: 6, md: 8, lg: 10 };

export default function Button({
    title,
    onPress,
    variant = 'primary',
    size = 'md',
    icon,
    loading,
    disabled,
    style,
    full,
    testID,
    oneLine
}: Props) {
    const { colors } = useTheme();
    const solid = variant === 'primary' || variant === 'gradient'
        || variant === 'danger';
    // The gradient is deep in every skin and mode: white reads best on
    // it. 'light' is the white pill on a hero card: its ink is the deep
    // gradient tone, because primary is a pastel in dark mode.
    const fg = variant === 'gradient' ? colors.onHero
        : variant === 'light' ? colors.gradient[0]
            : solid ? colors.onPrimary
                : variant === 'secondary' ? colors.primary : colors.text;
    const bg = variant === 'primary' ? colors.primary
        : variant === 'danger' ? colors.danger
            : variant === 'secondary' ? colors.primaryLight
                : variant === 'light' ? colors.onHero
                    : 'transparent';

    const inner = (
        <View
            style={{
                // minHeight: long pt-BR titles and big Dynamic Type wrap
                // to a second line instead of being clipped.
                minHeight: HEIGHT[size],
                paddingVertical: PAD_Y[size],
                paddingHorizontal: PAD_X[size],
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8
            }}
        >
            {loading ? <ActivityIndicator color={fg} /> : icon}
            <T
                variant={size === 'sm' ? 'small' : 'bodyStrong'}
                color={fg}
                style={{
                    fontWeight: '700',
                    flexShrink: 1,
                    fontSize: (oneLine ? ROW_FONT : FONT)[size]
                }}
                // Small and row buttons sit side by side: shrink a
                // little instead of growing a second line. A lone
                // button may wrap, but only between words.
                numberOfLines={size === 'sm' || oneLine ? 1 : 2}
                adjustsFontSizeToFit={size === 'sm' || oneLine}
                minimumFontScale={0.85}
                center
            >
                {title}
            </T>
        </View>
    );

    return (
        <Pressable
            onPress={onPress}
            testID={testID}
            disabled={disabled || loading}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={{ disabled: !!(disabled || loading) }}
            hitSlop={size === 'sm' ? 4 : 0}
            style={({ pressed }) => [
                {
                    borderRadius: 14,
                    overflow: 'hidden',
                    backgroundColor: variant === 'gradient' ? undefined : bg,
                    opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                    alignSelf: full ? 'stretch' : 'auto',
                    maxWidth: '100%',
                    flexShrink: 1
                },
                style
            ]}
        >
            {variant === 'gradient' ? (
                <LinearGradient
                    colors={colors.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                >
                    {inner}
                </LinearGradient>
            ) : inner}
        </Pressable>
    );
}
