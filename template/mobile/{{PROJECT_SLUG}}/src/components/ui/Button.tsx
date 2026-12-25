import type { ReactNode } from 'react';
import type {
    StyleProp,
    ViewStyle
} from 'react-native';
import {
    ActivityIndicator,
    Pressable,
    View
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import type { ThemePalette } from '@/theme/colors';
import T from './Text';

type Variant = 'primary' | 'gradient' | 'secondary' | 'ghost' | 'danger'
    | 'light';

interface Look {
    fg: string;
    bg?: string;
}

interface Props {
    title: string;
    onPress: () => void;
    variant?: Variant;
    size?: 'sm' | 'md' | 'lg';
    icon?: ReactNode;
    loading?: boolean;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
    full?: boolean;
    testID?: string;
    oneLine?: boolean;
}

export const HEIGHT = { sm: 38, md: 48, lg: 56 };
export const PAD_X = { sm: 14, md: 20, lg: 24 };
export const FONT = { sm: 14, md: 16, lg: 17 };
export const ROW_FONT = { sm: 14, md: 15, lg: 16 };
const PAD_Y = { sm: 6, md: 8, lg: 10 };

function lookOf(variant: Variant, colors: ThemePalette): Look {
    const looks: Record<Variant, Look> = {
        primary: { fg: colors.onPrimary, bg: colors.primary },
        gradient: { fg: colors.onHero },
        danger: { fg: colors.onPrimary, bg: colors.danger },
        secondary: { fg: colors.primary, bg: colors.primaryLight },
        light: { fg: colors.gradient[0], bg: colors.onHero },
        ghost: { fg: colors.text, bg: 'transparent' }
    };
    return looks[variant];
}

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
    const { fg, bg } = lookOf(variant, colors);

    const inner = (
        <View
            style={{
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
                    backgroundColor: bg,
                    opacity: (disabled && 0.45) || (pressed ? 0.85 : 1),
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
