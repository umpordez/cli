import { getDb } from './db';

export async function getJsonPref<V>(key: string, fallback: V): Promise<V> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM prefs WHERE key = ?',
        [key]
    );
    if (!row) {
        return fallback;
    }
    try {
        return JSON.parse(row.value) as V;
    } catch (err) {
        console.error(`[prefs] bad json for ${key}`, err);
        return fallback;
    }
}

export async function setJsonPref<V>(key: string, value: V): Promise<void> {
    const db = await getDb();
    await db.runAsync(
        `INSERT INTO prefs (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [key, JSON.stringify(value)]
    );
}
