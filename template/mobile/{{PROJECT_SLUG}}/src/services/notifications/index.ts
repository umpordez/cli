import { NativeModules } from 'react-native';

type PermissionStatus = 'granted' | 'denied' | 'undetermined';

interface NotificationContent {
    title: string;
    body: string;
    data: Record<string, string>;
}

export interface ScheduledNotification {
    id: string;
    title: string;
    body: string;
    fireAt: number;
    data?: Record<string, string>;
}

interface NativeNotificationsModule {
    requestPermission: () => Promise<PermissionStatus>;
    getStatus: () => Promise<PermissionStatus>;
    schedule: (notification: ScheduledNotification) => Promise<unknown>;
    cancel: (id: string) => Promise<unknown>;
    cancelAll: () => Promise<unknown>;
    consumePending: () => Promise<NotificationContent | null>;
}

const Native = NativeModules.AppNotifications as
    NativeNotificationsModule | undefined;

export async function requestNotificationPermission(
): Promise<PermissionStatus> {
    return await Native?.requestPermission() ?? 'undetermined';
}

export async function getNotificationStatus(): Promise<PermissionStatus> {
    return await Native?.getStatus() ?? 'undetermined';
}

export async function scheduleNotification(
    notification: ScheduledNotification
): Promise<void> {
    await Native?.schedule(notification);
}

export async function cancelNotification(id: string): Promise<void> {
    await Native?.cancel(id);
}

export async function cancelAllNotifications(): Promise<void> {
    await Native?.cancelAll();
}

export async function consumePendingNotification(
): Promise<NotificationContent | null> {
    return await Native?.consumePending() ?? null;
}
