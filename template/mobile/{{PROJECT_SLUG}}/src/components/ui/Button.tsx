import { ReactNode } from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import T from './Text';

interface Props {
    title: string;
    onPress: () => void;
    // 'danger' is soft: for sign out, delete account...
    variant?: 'primary' | 'secondary' | 'danger';
    icon?: ReactNode;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
}

export default function Button({
    title,
    onPress,
    variant = 'primary',
    icon,
    disabled,
    style
}: Props) {
    const { colors } = useTheme();
    const look = {
        primary: { fg: colors.onPrimary, bg: colors.primary },
        secondary: { fg: colors.primary, bg: colors.primaryLight },
        danger: { fg: colors.danger, bg: colors.dangerLight }
    }[variant];

    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={title}
            style={({ pressed }) => [
                {
                    height: 48,
                    paddingHorizontal: 20,
                    borderRadius: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    backgroundColor: look.bg,
                    opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
                    transform: [{ scale: pressed ? 0.98 : 1 }]
                },
                style
            ]}
        >
            {icon}
            <T variant="bodyStrong" style={{ color: look.fg }}>
                {title}
            </T>
        </Pressable>
    );
}
