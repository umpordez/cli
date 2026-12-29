import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getDb, initDb } from './db';

export interface Item {
    id: string;
    title: string;
    created_at: string;
}

async function openDb(): Promise<SQLiteDatabase> {
    await initDb();
    return getDb();
}

export async function listItems(): Promise<Item[]> {
    const db = await openDb();
    return db.getAllAsync<Item>(
        `SELECT id, title, created_at FROM items
         ORDER BY created_at DESC, rowid DESC`
    );
}

export async function createItem(title: string): Promise<void> {
    const db = await openDb();
    await db.runAsync(
        'INSERT INTO items (id, title) VALUES (?, ?)',
        [Crypto.randomUUID(), title]
    );
}

export async function deleteItem(id: string): Promise<void> {
    const db = await openDb();
    await db.runAsync('DELETE FROM items WHERE id = ?', [id]);
}

export async function restoreItem(item: Item): Promise<void> {
    const db = await openDb();
    await db.runAsync(
        'INSERT INTO items (id, title, created_at) VALUES (?, ?, ?)',
        [item.id, item.title, item.created_at]
    );
}
