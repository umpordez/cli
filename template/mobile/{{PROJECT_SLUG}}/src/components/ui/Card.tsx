import { ReactNode } from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';

interface Props {
    children: ReactNode;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
    // 'hero' = brand gradient, white text inside.
    variant?: 'default' | 'soft' | 'hero' | 'outline';
    padded?: boolean;
    accessibilityLabel?: string;
    // For e2e and screenshot flows.
    testID?: string;
}

export default function Card({
    children,
    onPress,
    style,
    variant = 'default',
    padded = true,
    accessibilityLabel,
    testID
}: Props) {
    const { colors } = useTheme();
    const base: ViewStyle = {
        borderRadius: 20,
        padding: padded ? 18 : 0,
        overflow: 'hidden'
    };

    let body: ReactNode;
    if (variant === 'hero') {
        body = (
            <LinearGradient
                colors={colors.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[base, style]}
            >
                {children}
            </LinearGradient>
        );
    } else {
        const look: ViewStyle = variant === 'soft'
            ? { backgroundColor: colors.cardAlt }
            : variant === 'outline'
                ? { borderWidth: 1.5, borderColor: colors.border }
                : {
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border
                };
        body = <View style={[base, look, style]}>{children}</View>;
    }

    if (!onPress) {
        return body;
    }
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            testID={testID}
            style={({ pressed }) => ({
                transform: [{ scale: pressed ? 0.98 : 1 }],
                opacity: pressed ? 0.92 : 1
            })}
        >
            {body}
        </Pressable>
    );
}
