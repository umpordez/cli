import { getDb } from './db';

export interface Item {
    id: number;
    title: string;
    done: boolean;
    created_at: string;
}

type ItemRow = Omit<Item, 'done'> & { done: number };

export async function listItems(): Promise<Item[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<ItemRow>(
        'SELECT * FROM items ORDER BY done ASC, id DESC'
    );
    return rows.map(row => ({ ...row, done: row.done === 1 }));
}

export async function createItem(title: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('INSERT INTO items (title) VALUES (?)', [title]);
}

export async function setItemDone(
    id: number,
    done: boolean
): Promise<void> {
    const db = await getDb();
    await db.runAsync(
        'UPDATE items SET done = ? WHERE id = ?',
        [done ? 1 : 0, id]
    );
}

export async function deleteItem(id: number): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM items WHERE id = ?', [id]);
}

export async function restoreItem(item: Item): Promise<void> {
    const db = await getDb();
    await db.runAsync(
        `INSERT INTO items (id, title, done, created_at)
         VALUES (?, ?, ?, ?)`,
        [item.id, item.title, item.done ? 1 : 0, item.created_at]
    );
}
