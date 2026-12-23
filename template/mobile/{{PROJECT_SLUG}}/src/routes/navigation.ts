import {
    createNavigationContainerRef,
    type NavigationContainerRefWithCurrent
} from '@react-navigation/native';
import type { AppStackParamList } from './types';

type Nav = NavigationContainerRefWithCurrent<AppStackParamList>;
type Target = (nav: Nav) => void;

export const navigationRef: Nav =
    createNavigationContainerRef<AppStackParamList>();

let pending: Target | null = null;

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

export function flushPendingTarget(): void {
    if (pending) {
        const target = pending;
        pending = null;
        openWhenReady(target);
    }
}
