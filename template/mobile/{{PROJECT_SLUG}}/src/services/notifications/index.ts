import { NativeModules, Platform } from 'react-native';

interface NativeNotificationsModule {
    requestPermission: () => Promise<'granted' | 'denied' | 'undetermined'>;
    getStatus: () => Promise<'granted' | 'denied' | 'undetermined'>;
    schedule: (args: {
        id: string;
        title: string;
        body: string;
        fireAt: number;
        data?: Record<string, string>;
    }) => Promise<unknown>;
    cancel: (id: string) => Promise<unknown>;
    cancelAll: () => Promise<unknown>;
    consumePending: () => Promise<{
        title: string;
        body: string;
        data: Record<string, string>;
    } | null>;
}

const Native = NativeModules.AppNotifications as
    NativeNotificationsModule | undefined;

function isAvailable(): boolean {
    return !!Native;
}

export async function requestNotificationPermission(): Promise<
    'granted' | 'denied' | 'undetermined'
> {
    if (!isAvailable()) {
        return 'undetermined';
    }
    return Native!.requestPermission();
}

export async function getNotificationStatus(): Promise<
    'granted' | 'denied' | 'undetermined'
> {
    if (!isAvailable()) {
        return 'undetermined';
    }
    return Native!.getStatus();
}

export interface ScheduledNotification {
    id: string;
    title: string;
    body: string;
    fireAt: number;
    data?: Record<string, string>;
}

export async function scheduleNotification(
    n: ScheduledNotification
): Promise<void> {
    if (!isAvailable()) {
        return;
    }
    await Native!.schedule(n);
}

export async function cancelNotification(id: string): Promise<void> {
    if (!isAvailable()) {
        return;
    }
    await Native!.cancel(id);
}

export async function cancelAllNotifications(): Promise<void> {
    if (!isAvailable()) {
        return;
    }
    await Native!.cancelAll();
}

export async function consumePendingNotification(): Promise<{
    title: string;
    body: string;
    data: Record<string, string>;
} | null> {
    if (!isAvailable()) {
        return null;
    }
    return Native!.consumePending();
}

export const NotificationsAvailable = Platform.select({
    ios: true,
    android: true,
    default: false
});
