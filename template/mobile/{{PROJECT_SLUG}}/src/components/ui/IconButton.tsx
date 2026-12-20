import { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

interface Props {
    icon: ReactNode;
    onPress: () => void;
    // Screen readers say this; icon buttons have no visible text.
    label: string;
    background?: string;
    size?: number;
}

/** A round icon-only button with a 44pt touch target. */
export default function IconButton({
    icon,
    onPress,
    label,
    background,
    size = 40
}: Props) {
    const { colors } = useTheme();
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={Math.max(0, (44 - size) / 2)}
            style={({ pressed }) => ({
                width: size,
                height: size,
                borderRadius: size / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: background ?? colors.cardAlt,
                opacity: pressed ? 0.7 : 1
            })}
        >
            {icon}
        </Pressable>
    );
}
