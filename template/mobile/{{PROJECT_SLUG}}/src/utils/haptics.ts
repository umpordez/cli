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
