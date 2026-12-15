/**
 * SQLite migrations, in order. Each one runs once per device, inside a
 * transaction. Never edit or reorder one that already ran somewhere —
 * append a new string instead.
 */
export const MIGRATIONS: string[] = [
    // 1 — example table, rename it to your own thing
    `
        CREATE TABLE items (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            title       TEXT NOT NULL,
            done        INTEGER NOT NULL DEFAULT 0,
            created_at  TEXT NOT NULL
                DEFAULT (datetime('now', 'localtime'))
        );
    `
];
