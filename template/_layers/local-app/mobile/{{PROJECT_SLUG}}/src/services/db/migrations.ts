export const MIGRATIONS: string[] = [
    `
        CREATE TABLE items (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            title       TEXT NOT NULL,
            done        INTEGER NOT NULL DEFAULT 0,
            created_at  TEXT NOT NULL
                DEFAULT (datetime('now', 'localtime'))
        );
    `,
    `
        CREATE TABLE prefs (
            key    TEXT PRIMARY KEY,
            value  TEXT NOT NULL
        );
    `
];
