import * as SQLite from 'expo-sqlite';
import { MIGRATIONS, USER_TABLES } from './migrations';

const DB_FILENAME = '{{PROJECT_SLUG}}.db';

let _db: SQLite.SQLiteDatabase | null = null;
let _initPromise: Promise<void> | null = null;
let _signed = false;

export function setDbSigned(value: boolean): void {
    _signed = value;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
    if (_db) {
        return _db;
    }
    _db = await SQLite.openDatabaseAsync(DB_FILENAME);
    await _db.execAsync('PRAGMA journal_mode = WAL;');
    return _db;
}

async function runMigrations(): Promise<void> {
    const db = await getDb();
    await db.execAsync(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version     INTEGER PRIMARY KEY,
            description TEXT,
            ran_at      TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
    `);

    const applied = await db.getAllAsync<{ version: number }>(
        'SELECT version FROM schema_migrations ORDER BY version ASC'
    );
    const appliedSet = new Set(applied.map(r => r.version));

    for (const migration of MIGRATIONS) {
        if (appliedSet.has(migration.version)) {
            continue;
        }
        await db.execAsync(migration.up);
        await db.runAsync(
            'INSERT OR IGNORE INTO schema_migrations '
            + '(version, description) VALUES (?, ?)',
            [migration.version, migration.description]
        );
    }
}

export function initDb(): Promise<void> {
    _initPromise ??= runMigrations();
    return _initPromise;
}

export async function clearUserData(): Promise<void> {
    try {
        const db = await getDb();
        const drops = [...USER_TABLES, 'schema_migrations']
            .map(t => `DROP TABLE IF EXISTS ${t};`)
            .join('\n');
        await db.execAsync(drops);
    } catch (err) {
        console.warn('[db] clearUserData error:', err);
    } finally {
        _db = null;
        _initPromise = null;
    }
}

export function isDbSigned(): boolean {
    return _signed;
}
