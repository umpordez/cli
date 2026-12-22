import { View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

interface Props {
    // 0..1
    value: number;
    color?: string;
    track?: string;
    height?: number;
}

export default function ProgressBar({
    value,
    color,
    track,
    height = 8
}: Props) {
    const { colors } = useTheme();
    const pct = Math.max(0, Math.min(1, value)) * 100;
    return (
        <View
            style={{
                height,
                borderRadius: height,
                backgroundColor: track ?? colors.bgSoft,
                overflow: 'hidden'
            }}
        >
            {pct > 0 && (
                <View
                    style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: height,
                        backgroundColor: color ?? colors.primary
                    }}
                />
            )}
        </View>
    );
}
