/**
 * Haptics, by what happened instead of by motor pattern. Sparingly:
 * a finished save or a warning, never every tap.
 *
 *     haptic('success');
 *
 * A device without a haptic engine rejects the call; that is logged
 * and never reaches the caller.
 */

import * as Haptics from 'expo-haptics';

export type Haptic = 'select' | 'success' | 'warning' | 'error';

const NOTIFICATION = {
    success: Haptics.NotificationFeedbackType.Success,
    warning: Haptics.NotificationFeedbackType.Warning,
    error: Haptics.NotificationFeedbackType.Error
};

export function haptic(kind: Haptic): void {
    const run = kind === 'select'
        ? Haptics.selectionAsync()
        : Haptics.notificationAsync(NOTIFICATION[kind]);
    run.catch(err => console.error('[haptics]', kind, err));
}
