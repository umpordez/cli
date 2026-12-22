import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import T from './Text';

interface Props {
    title: string;
    subtitle?: string | null;
    // Left side: usually an IconBadge.
    left?: ReactNode;
    // Right side; a chevron is shown when pressable and none is given.
    right?: ReactNode;
    onPress?: () => void;
    titleLines?: number;
    subtitleLines?: number;
    testID?: string;
}

/** A list line: icon, title, subtitle, chevron. */
export default function Row({
    title,
    subtitle,
    left,
    right,
    onPress,
    titleLines = 2,
    subtitleLines = 2,
    testID
}: Props) {
    const { colors } = useTheme();
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 12,
                minHeight: 52
            }}
        >
            {left}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <T variant="bodyStrong" numberOfLines={titleLines}>
                    {title}
                </T>
                {!!subtitle && (
                    <T
                        variant="small"
                        tone="textSec"
                        numberOfLines={subtitleLines}
                    >
                        {subtitle}
                    </T>
                )}
            </View>
            {right != null ? (
                <View style={{ flexShrink: 1, maxWidth: '45%' }}>
                    {right}
                </View>
            ) : (onPress && (
                <ChevronRight size={18} color={colors.textMuted} />
            ))}
        </View>
    );
    if (!onPress) {
        return body;
    }
    return (
        <Pressable
            onPress={onPress}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={title}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
            {body}
        </Pressable>
    );
}
