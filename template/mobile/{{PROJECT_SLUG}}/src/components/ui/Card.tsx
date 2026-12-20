import { ReactNode } from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

interface Props {
    children: ReactNode;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
    // 'soft' = no border, a tone off the background.
    variant?: 'default' | 'soft';
    accessibilityLabel?: string;
    testID?: string;
}

export default function Card({
    children,
    onPress,
    style,
    variant = 'default',
    accessibilityLabel,
    testID
}: Props) {
    const { colors } = useTheme();
    const look: ViewStyle = variant === 'soft'
        ? { backgroundColor: colors.cardAlt }
        : {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border
        };
    const body = (
        <View style={[{ borderRadius: 16, padding: 16 }, look, style]}>
            {children}
        </View>
    );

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
