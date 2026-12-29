export interface Migration {
    version: number;
    description: string;
    up: string;
}

export const MIGRATIONS: Migration[] = [
    {
        version: 1,
        description: 'Initial schema: example user-scoped tables',
        up: `
            CREATE TABLE IF NOT EXISTS prefs (
                key         TEXT NOT NULL PRIMARY KEY,
                value       TEXT,
                updated_at  TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime'))
            );

            CREATE TABLE IF NOT EXISTS activity_log (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                kind        TEXT NOT NULL,
                payload     TEXT,
                created_at  TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime'))
            );

            CREATE INDEX IF NOT EXISTS idx_activity_log_kind
                ON activity_log(kind, created_at);
        `
    },
    {
        version: 2,
        description: 'Shared content catalog (populated by contentSync)',
        up: `
            CREATE TABLE IF NOT EXISTS content_catalog (
                id          TEXT NOT NULL,
                type        TEXT NOT NULL,
                data        TEXT NOT NULL,
                version     INTEGER NOT NULL DEFAULT 1,
                source      TEXT NOT NULL DEFAULT 'local',
                synced_at   TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime')),
                PRIMARY KEY (id, type)
            );

            CREATE INDEX IF NOT EXISTS idx_content_catalog_type
                ON content_catalog(type);
        `
    },
    {
        version: 3,
        description: 'Items, what the person creates',
        up: `
            CREATE TABLE IF NOT EXISTS items (
                id          TEXT NOT NULL PRIMARY KEY,
                title       TEXT NOT NULL,
                created_at  TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime'))
            );
        `
    }
];

export const USER_TABLES = [
    'prefs',
    'activity_log',
    'items'
] as const;

export const SHARED_TABLES = [
    'content_catalog',
    'schema_migrations'
] as const;
