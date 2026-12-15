/**
 * The app's database: one SQLite file on the device.
 *
 * App.tsx awaits initDb() before rendering, so services can call
 * getDb() and assume every table exists. Screens never import this
 * file — they go through a service (see ../items.ts).
 */

import * as SQLite from 'expo-sqlite';
import { MIGRATIONS } from './migrations';

const DB_FILENAME = '{{PROJECT_SLUG}}.db';

let _db: Promise<SQLite.SQLiteDatabase> | null = null;

async function openDb(): Promise<SQLite.SQLiteDatabase> {
    const db = await SQLite.openDatabaseAsync(DB_FILENAME);
    await db.execAsync(
        'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;'
    );
    await runMigrations(db);
    return db;
}

// `PRAGMA user_version` holds how many migrations already ran.
async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
    const row = await db.getFirstAsync<{ user_version: number }>(
        'PRAGMA user_version'
    );
    const done = row?.user_version ?? 0;

    for (let i = done; i < MIGRATIONS.length; i++) {
        await db.withTransactionAsync(async () => {
            await db.execAsync(MIGRATIONS[i]);
            await db.execAsync(`PRAGMA user_version = ${i + 1}`);
        });
    }
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!_db) {
        _db = openDb();
    }
    return _db;
}

export async function initDb(): Promise<void> {
    await getDb();
}
