import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface Layout {
    /** Tablet-sized screen: the shortest side is 600dp or more. */
    isWide: boolean;
    /** Width of the centered content column. */
    column: number;
}

// Android's own tablet qualifier (sw600dp), on the shortest side so
// it doesn't flip when the device rotates.
const WIDE_MIN = 600;

// A line of text or a list row wider than this is harder to read,
// not easier: on a tablet the content stays a column and is centered.
const COLUMN_MAX = 640;

/**
 * One layout for phone and tablet: the same screen, in a column that
 * stops growing. `Screen` and `Sheet` already use it; a screen that
 * draws outside them reads `column` instead of the window width.
 */
export function useLayout(): Layout {
    const { width, height } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const inner = Math.max(0, width - insets.left - insets.right);

    return {
        isWide: Math.min(width, height) >= WIDE_MIN,
        column: Math.min(inner, COLUMN_MAX)
    };
}
