import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { fetchApi } from '../fetch-api';
import { exportUserTables, importUserTables } from './export';
import { restoreOnce } from './restore-once';

const RESTORED_KEY = '@{{PROJECT_SLUG}}:backup_restored';

const infoResponse = z.object({
    ok: z.boolean(),
    exists: z.boolean().optional(),
    lastModified: z.string().optional(),
    size: z.number().optional(),
    message: z.string().optional()
});

const urlResponse = z.object({
    ok: z.boolean(),
    url: z.string().optional(),
    message: z.string().optional()
});

const promoteResponse = z.object({
    ok: z.boolean(),
    message: z.string().optional()
});

const backupPayload = z.object({
    version: z.number(),
    exportedAt: z.string(),
    tables: z.record(
        z.string(),
        z.array(z.record(z.string(), z.unknown()))
    )
});

export interface BackupInfo {
    exists: boolean;
    lastModified?: string | undefined;
    size?: number | undefined;
}

export async function getBackupInfo(token: string): Promise<BackupInfo> {
    const data = await fetchApi('/api/backup/info', infoResponse, { token });
    if (!data.ok) {
        throw new Error(data.message ?? 'Failed to get backup info');
    }
    return {
        exists: data.exists === true,
        lastModified: data.lastModified,
        size: data.size
    };
}

export async function backupToCloud(
    token: string
): Promise<{ uploadedAt: string; restored: boolean }> {
    const restored = await restoreFromCloud(token);
    const backup = await exportUserTables();
    const body = JSON.stringify(backup);

    const urlData = await fetchApi('/api/backup/upload-url', urlResponse, {
        method: 'POST',
        token
    });
    if (!urlData.ok || !urlData.url) {
        throw new Error(urlData.message ?? 'Failed to get upload URL');
    }

    const uploadRes = await fetch(urlData.url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body
    });
    if (!uploadRes.ok) {
        throw new Error(`S3 upload failed: ${uploadRes.status}`);
    }

    const promoteData = await fetchApi(
        '/api/backup/promote',
        promoteResponse,
        { method: 'POST', token }
    );
    if (!promoteData.ok) {
        throw new Error(
            promoteData.message ?? 'Failed to promote backup'
        );
    }

    return { uploadedAt: new Date().toISOString(), restored };
}

async function download(token: string): Promise<boolean> {
    const urlData = await fetchApi(
        '/api/backup/download-url',
        urlResponse,
        { token }
    );
    if (!urlData.ok || !urlData.url) {
        return false;
    }

    const dlRes = await fetch(urlData.url);
    if (!dlRes.ok) {
        throw new Error(`S3 download failed: ${dlRes.status}`);
    }

    await importUserTables(backupPayload.parse(await dlRes.json()));
    return true;
}

export function restoreFromCloud(token: string): Promise<boolean> {
    return restoreOnce({
        isDone: async () => await AsyncStorage.getItem(RESTORED_KEY) === 'true',
        restore: () => download(token),
        markDone: () => AsyncStorage.setItem(RESTORED_KEY, 'true')
    });
}

export function forgetRestore(): Promise<void> {
    return AsyncStorage.removeItem(RESTORED_KEY);
}
