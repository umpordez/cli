import { demandSigned, getDb, initDb } from '../db';
import { mergeTables, readTables, type Tables } from './tables';

const BACKUP_VERSION = 1;

export interface BackupPayload {
    version: number;
    exportedAt: string;
    tables: Tables;
}

export async function exportUserTables(): Promise<BackupPayload> {
    return {
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        tables: await readTables(await getDb())
    };
}

export async function importUserTables(
    backup: BackupPayload
): Promise<void> {
    if (!demandSigned()) {
        throw new Error('Signed out before the backup was restored');
    }
    await initDb();
    const db = await getDb();
    await db.withTransactionAsync(() => mergeTables(db, backup.tables));
}
