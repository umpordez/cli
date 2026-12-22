import { getDb, USER_TABLES } from '../db';

const BACKUP_VERSION = 1;
const COLUMN_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface BackupPayload {
    version: number;
    exportedAt: string;
    tables: Record<string, Record<string, unknown>[]>;
}

export async function exportUserTables(): Promise<BackupPayload> {
    const db = await getDb();
    const tables: BackupPayload['tables'] = {};

    for (const table of USER_TABLES) {
        tables[table] = await db.getAllAsync<Record<string, unknown>>(
            `SELECT * FROM ${table} ORDER BY id ASC`
        );
    }

    return {
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        tables
    };
}

export async function importUserTables(
    backup: BackupPayload
): Promise<void> {
    if (!backup?.tables) {
        throw new Error('Invalid backup format');
    }

    const db = await getDb();
    await db.withTransactionAsync(async () => {
        for (const table of USER_TABLES) {
            const rows = backup.tables[table];
            if (!Array.isArray(rows)) {
                continue;
            }

            await db.runAsync(`DELETE FROM ${table}`);

            for (const row of rows) {
                const cols = Object.keys(row);
                if (cols.length === 0) {
                    continue;
                }
                const strange = cols.find(col => !COLUMN_NAME.test(col));
                if (strange !== undefined) {
                    throw new Error(
                        `Invalid backup: column "${strange}" in ${table}`
                    );
                }
                const placeholders = cols.map(() => '?').join(', ');
                const values = cols.map(c => row[c]) as
                    SqliteParam[];
                await db.runAsync(
                    `INSERT INTO ${table} (${cols.join(', ')}) `
                    + `VALUES (${placeholders})`,
                    values
                );
            }
        }
    });
}

type SqliteParam = string | number | boolean | null | Uint8Array;
