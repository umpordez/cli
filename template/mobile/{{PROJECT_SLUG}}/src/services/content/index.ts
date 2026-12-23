import { z } from 'zod';
import { getDb } from '../db';

export interface CatalogItem {
    id: string;
    type: string;
    [key: string]: unknown;
}

interface CatalogRow {
    id: string;
    type: string;
    data: string;
}

const fields = z.record(z.string(), z.unknown());

function parseRow(row: CatalogRow): CatalogItem {
    try {
        return {
            ...fields.parse(JSON.parse(row.data)),
            id: row.id,
            type: row.type
        };
    } catch (err) {
        console.warn(`[content] ${row.type}/${row.id} cannot be read`, err);
        return { id: row.id, type: row.type };
    }
}

export async function getContentItem(
    type: string,
    id: string
): Promise<CatalogItem | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<CatalogRow>(
        'SELECT id, type, data FROM content_catalog '
        + 'WHERE id = ? AND type = ?',
        [id, type]
    );
    return row ? parseRow(row) : null;
}

export async function getContentByType(
    type: string
): Promise<CatalogItem[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<CatalogRow>(
        'SELECT id, type, data FROM content_catalog WHERE type = ?',
        [type]
    );
    return rows.map(parseRow);
}

export async function getContentTypes(): Promise<string[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{ type: string }>(
        'SELECT DISTINCT type FROM content_catalog ORDER BY type ASC'
    );
    return rows.map(r => r.type);
}

export { syncAllContent, ensureContentReady } from './sync';
export { getAssetUrl, clearAssetCache } from './assetCache';
