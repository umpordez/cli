import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import T from './Text';

interface Props {
    label: string;
    selected?: boolean;
    onPress?: () => void;
    icon?: ReactNode;
    // Fixed colors instead of the selected/unselected look.
    color?: string;
    background?: string;
    size?: 'sm' | 'md';
}

/** Pills: filters, tags, states. */
export default function Chip({
    label,
    selected,
    onPress,
    icon,
    color,
    background,
    size = 'md'
}: Props) {
    const { colors } = useTheme();
    const fg = color ?? (selected ? colors.onPrimary : colors.textSec);
    const bg = background
        ?? (selected ? colors.primary : colors.cardAlt);
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: size === 'sm' ? 9 : 13,
                paddingVertical: size === 'sm' ? 4 : 8,
                borderRadius: 999,
                backgroundColor: bg,
                // Long pt-BR/es labels wrap inside the pill instead of
                // pushing it past the edge of a row; flex-start keeps
                // it a pill in column layouts instead of stretching.
                alignSelf: 'flex-start',
                maxWidth: '100%',
                flexShrink: 1
            }}
        >
            {icon}
            <T
                variant={size === 'sm' ? 'caption' : 'small'}
                color={fg}
                style={{ fontWeight: '600', flexShrink: 1 }}
                numberOfLines={2}
            >
                {label}
            </T>
        </View>
    );
    if (!onPress) {
        return body;
    }
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            hitSlop={size === 'sm' ? 10 : 4}
            style={({ pressed }) => ({
                opacity: pressed ? 0.7 : 1,
                alignSelf: 'flex-start',
                maxWidth: '100%',
                flexShrink: 1
            })}
        >
            {body}
        </Pressable>
    );
}
