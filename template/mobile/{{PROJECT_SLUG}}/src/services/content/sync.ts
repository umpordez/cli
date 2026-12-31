import { z } from 'zod';
import { fetchApi } from '../fetch-api';
import { getDb } from '../db';
import { getPref, writePref } from '../db/prefs';

const VERSION_PREF_KEY = '@{{PROJECT_SLUG}}:content_version';

const versionResponse = z.object({
    ok: z.boolean(),
    version: z.string()
});

const catalogItem = z.looseObject({ id: z.string(), type: z.string() });

type CatalogItem = z.infer<typeof catalogItem>;

const catalogResponse = versionResponse.extend({
    items: z.array(catalogItem)
});

let markFirstSyncSettled: () => void;

const firstSync = new Promise<void>(resolve => {
    markFirstSyncSettled = resolve;
});

export function ensureContentReady(): Promise<void> {
    return firstSync;
}

async function applyCatalog(items: CatalogItem[]): Promise<void> {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM content_catalog');
        for (const item of items) {
            await db.runAsync(
                'INSERT INTO content_catalog '
                + '(id, type, data, source) '
                + 'VALUES (?, ?, ?, ?)',
                [item.id, item.type, JSON.stringify(item), 'server']
            );
        }
    });
}

export async function syncAllContent(): Promise<{
    changed: boolean;
    version: string;
}> {
    try {
        const versionRes = await fetchApi(
            '/api/content/version',
            versionResponse,
            { timeoutMs: 5000 }
        );
        if (!versionRes.ok) {
            throw new Error('Version probe failed');
        }

        const localVersion = await getPref(VERSION_PREF_KEY);
        if (localVersion === versionRes.version) {
            return { changed: false, version: versionRes.version };
        }

        const catalog = await fetchApi(
            '/api/content/catalog',
            catalogResponse,
            { timeoutMs: 30_000 }
        );
        if (!catalog.ok) {
            throw new Error('Catalog fetch failed');
        }

        await applyCatalog(catalog.items);
        await writePref(VERSION_PREF_KEY, catalog.version);
        return { changed: true, version: catalog.version };
    } catch (err) {
        console.warn(
            '[contentSync] sync failed:',
            (err as Error).message
        );
        throw err;
    } finally {
        markFirstSyncSettled();
    }
}
