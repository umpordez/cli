import { getDb, isDbSigned } from './index';

export async function getPref(key: string): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string | null }>(
        'SELECT value FROM prefs WHERE key = ?',
        [key]
    );
    return row?.value ?? null;
}

export async function writePref(
    key: string,
    value: string | null
): Promise<void> {
    const db = await getDb();
    await db.runAsync(
        'INSERT INTO prefs (key, value) VALUES (?, ?) '
        + 'ON CONFLICT(key) DO UPDATE SET '
        + 'value = excluded.value, '
        + "updated_at = datetime('now', 'localtime')",
        [key, value]
    );
}

export async function setPref(
    key: string,
    value: string | null
): Promise<void> {
    if (isDbSigned()) {
        await writePref(key, value);
    }
}

export async function deletePref(key: string): Promise<void> {
    if (!isDbSigned()) {
        return;
    }
    const db = await getDb();
    await db.runAsync('DELETE FROM prefs WHERE key = ?', [key]);
}
