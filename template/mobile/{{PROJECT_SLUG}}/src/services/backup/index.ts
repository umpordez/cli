import { fetchApi } from '../fetch-api';
import { exportUserTables, importUserTables } from './export';

export interface BackupInfo {
    exists: boolean;
    lastModified?: string;
    size?: number;
}

interface UploadUrlResponse {
    ok: boolean;
    url: string;
    message?: string;
}

interface DownloadUrlResponse {
    ok: boolean;
    url: string;
    message?: string;
}

interface BackupInfoResponse {
    ok: boolean;
    exists: boolean;
    lastModified?: string;
    size?: number;
    message?: string;
}

interface PromoteResponse {
    ok: boolean;
    message?: string;
}

export async function getBackupInfo(token: string): Promise<BackupInfo> {
    const data = await fetchApi<BackupInfoResponse>('/api/backup/info', {
        token
    });
    if (!data.ok) {
        throw new Error(data.message ?? 'Failed to get backup info');
    }
    return {
        exists: data.exists,
        lastModified: data.lastModified,
        size: data.size
    };
}

export async function backupToCloud(
    token: string
): Promise<{ uploadedAt: string }> {
    const backup = await exportUserTables();
    const body = JSON.stringify(backup);

    const urlData = await fetchApi<UploadUrlResponse>(
        '/api/backup/upload-url',
        { method: 'POST', token }
    );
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

    const promoteData = await fetchApi<PromoteResponse>(
        '/api/backup/promote',
        { method: 'POST', token }
    );
    if (!promoteData.ok) {
        throw new Error(
            promoteData.message ?? 'Failed to promote backup'
        );
    }

    return { uploadedAt: new Date().toISOString() };
}

export async function restoreFromCloud(
    token: string
): Promise<{ restoredAt: string } | null> {
    const urlData = await fetchApi<DownloadUrlResponse>(
        '/api/backup/download-url',
        { token }
    );
    if (!urlData.ok || !urlData.url) {
        return null;
    }

    const dlRes = await fetch(urlData.url);
    if (!dlRes.ok) {
        throw new Error(`S3 download failed: ${dlRes.status}`);
    }
    const backup = await dlRes.json();

    await importUserTables(backup);
    return { restoredAt: new Date().toISOString() };
}

export { exportUserTables, importUserTables };
