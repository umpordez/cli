/**
 * Navigation from outside a screen (a notification tap, a deep link).
 * The ref is given to the NavigationContainer in ./index.tsx.
 *
 *     openWhenReady(nav => nav.navigate('Thing', { id }));
 */

import {
    createNavigationContainerRef,
    NavigationContainerRefWithCurrent
} from '@react-navigation/native';
import type { AppStackParamList } from './types';

type Nav = NavigationContainerRefWithCurrent<AppStackParamList>;
type Target = (nav: Nav) => void;

export const navigationRef: Nav =
    createNavigationContainerRef<AppStackParamList>();

let pending: Target | null = null;

/** Opens a screen now, or as soon as navigation is ready. */
export function openWhenReady(target: Target): void {
    if (!navigationRef.isReady()) {
        pending = target;
        return;
    }
    try {
        target(navigationRef);
    } catch (err) {
        console.error('[navigation] open target failed', err);
    }
}

/** NavigationContainer onReady: a tap that cold-started the app. */
export function flushPendingTarget(): void {
    if (pending) {
        const target = pending;
        pending = null;
        openWhenReady(target);
    }
}
