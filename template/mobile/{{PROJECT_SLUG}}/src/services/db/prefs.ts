import { getDb, demandSigned } from './index';

export async function getPref(key: string): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string | null }>(
        'SELECT value FROM prefs WHERE key = ?',
        [key]
    );
    return row?.value ?? null;
}

export async function setPref(
    key: string,
    value: string | null
): Promise<void> {
    if (!demandSigned()) {
        return;
    }
    const db = await getDb();
    await db.runAsync(
        'INSERT INTO prefs (key, value) VALUES (?, ?) '
        + 'ON CONFLICT(key) DO UPDATE SET '
        + 'value = excluded.value, '
        + "updated_at = datetime('now', 'localtime')",
        [key, value]
    );
}

export async function deletePref(key: string): Promise<void> {
    if (!demandSigned()) {
        return;
    }
    const db = await getDb();
    await db.runAsync('DELETE FROM prefs WHERE key = ?', [key]);
}

export interface ActivityEntry {
    id: number;
    kind: string;
    payload: string | null;
    created_at: string;
}

export async function logActivity(
    kind: string,
    payload: object | null = null
): Promise<void> {
    if (!demandSigned()) {
        return;
    }
    const db = await getDb();
    await db.runAsync(
        'INSERT INTO activity_log (kind, payload) VALUES (?, ?)',
        [kind, payload ? JSON.stringify(payload) : null]
    );
}

export async function getRecentActivity(
    limit = 50
): Promise<ActivityEntry[]> {
    const db = await getDb();
    return db.getAllAsync<ActivityEntry>(
        'SELECT id, kind, payload, created_at FROM activity_log '
        + 'ORDER BY id DESC LIMIT ?',
        [limit]
    );
}
