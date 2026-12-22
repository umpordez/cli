import { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/contexts/ThemeContext';

interface Props {
    // 0..1
    value: number;
    size?: number;
    stroke?: number;
    color?: string;
    track?: string;
    children?: ReactNode;
}

/** Circular progress (a goal, a score). */
export default function Ring({
    value,
    size = 72,
    stroke = 8,
    color,
    track,
    children
}: Props) {
    const { colors } = useTheme();
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const v = Math.max(0, Math.min(1, value));
    return (
        <View style={{ width: size, height: size }}>
            <Svg width={size} height={size}>
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    stroke={track ?? colors.bgSoft}
                    strokeWidth={stroke}
                    fill="none"
                />
                {v > 0 && (
                    <Circle
                        cx={size / 2}
                        cy={size / 2}
                        r={r}
                        stroke={color ?? colors.primary}
                        strokeWidth={stroke}
                        // A round cap on a near-empty arc draws a dot that
                        // reads as progress; butt caps until it is visible.
                        strokeLinecap={v * c > stroke ? 'round' : 'butt'}
                        strokeDasharray={`${c} ${c}`}
                        strokeDashoffset={c * (1 - v)}
                        fill="none"
                        transform={`rotate(-90 ${size / 2} ${size / 2})`}
                    />
                )}
            </Svg>
            <View
                style={{
                    position: 'absolute',
                    inset: 0,
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                {children}
            </View>
        </View>
    );
}
