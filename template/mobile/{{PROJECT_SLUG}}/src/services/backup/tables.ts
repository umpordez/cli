import { USER_TABLES } from '../db/migrations';

const COLUMN_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

type SqliteParam = string | number | boolean | null | Uint8Array;
type Row = Record<string, unknown>;

export type Tables = Record<string, Row[]>;

export interface TablesDb {
    getAllAsync: <T>(sql: string) => Promise<T[]>;
    runAsync: (sql: string, params: SqliteParam[]) => Promise<unknown>;
}

export async function readTables(db: TablesDb): Promise<Tables> {
    const tables: Tables = {};
    for (const table of USER_TABLES) {
        tables[table] = await db.getAllAsync<Row>(
            `SELECT * FROM ${table} ORDER BY rowid ASC`
        );
    }
    return tables;
}

async function addRow(
    db: TablesDb,
    table: string,
    row: Row
): Promise<void> {
    const cols = Object.keys(row);
    if (cols.length === 0) {
        return;
    }
    const strange = cols.find(col => !COLUMN_NAME.test(col));
    if (strange !== undefined) {
        throw new Error(`Invalid backup: column "${strange}" in ${table}`);
    }
    await db.runAsync(
        `INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) `
        + `VALUES (${cols.map(() => '?').join(', ')})`,
        cols.map(col => row[col]) as SqliteParam[]
    );
}

export async function mergeTables(
    db: TablesDb,
    tables: Tables
): Promise<void> {
    for (const table of USER_TABLES) {
        for (const row of tables[table] ?? []) {
            await addRow(db, table, row);
        }
    }
}
