import { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

interface Props {
    icon: ReactNode;
    onPress: () => void;
    // Screen readers say this; icon buttons have no visible text.
    label: string;
    background?: string;
    size?: number;
    disabled?: boolean;
    testID?: string;
}

/** A round icon-only button with a 44pt touch target. */
export default function IconButton({
    icon,
    onPress,
    label,
    background,
    size = 40,
    disabled,
    testID
}: Props) {
    const { colors } = useTheme();
    const slop = Math.max(0, (44 - size) / 2);
    return (
        <Pressable
            onPress={onPress}
            testID={testID}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={slop}
            style={({ pressed }) => ({
                width: size,
                height: size,
                borderRadius: size / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: background ?? colors.cardAlt,
                opacity: disabled ? 0.4 : pressed ? 0.7 : 1
            })}
        >
            {icon}
        </Pressable>
    );
}
