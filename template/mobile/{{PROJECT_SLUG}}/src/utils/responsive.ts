import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface Layout {
    isWide: boolean;
    column: number;
}

const MIN_WIDE_SIDE = 600;

const MAX_COLUMN_WIDTH = 640;

export function useLayout(): Layout {
    const { width, height } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const inner = Math.max(0, width - insets.left - insets.right);

    return {
        isWide: Math.min(width, height) >= MIN_WIDE_SIDE,
        column: Math.min(inner, MAX_COLUMN_WIDTH)
    };
}
