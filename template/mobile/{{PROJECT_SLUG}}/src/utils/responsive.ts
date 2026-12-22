import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface Layout {
    isWide: boolean;
    column: number;
}

const WIDE_MIN = 600;

const COLUMN_MAX = 640;

export function useLayout(): Layout {
    const { width, height } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const inner = Math.max(0, width - insets.left - insets.right);

    return {
        isWide: Math.min(width, height) >= WIDE_MIN,
        column: Math.min(inner, COLUMN_MAX)
    };
}
