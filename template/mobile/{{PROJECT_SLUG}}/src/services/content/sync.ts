import { z } from 'zod';
import { fetchApi } from '../fetch-api';
import { getDb } from '../db';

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

let _firstSyncSettled = false;
let _firstSyncPromise: Promise<void> | null = null;
let _resolveFirstSync: (() => void) | null = null;

function markFirstSyncSettled() {
    if (_firstSyncSettled) {
        return;
    }
    _firstSyncSettled = true;
    _resolveFirstSync?.();
}

export function ensureContentReady(): Promise<void> {
    if (_firstSyncSettled) {
        return Promise.resolve();
    }
    if (!_firstSyncPromise) {
        _firstSyncPromise = new Promise(resolve => {
            _resolveFirstSync = resolve;
        });
    }
    return _firstSyncPromise;
}

async function getLocalVersion(): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string | null }>(
        'SELECT value FROM prefs WHERE key = ?',
        [VERSION_PREF_KEY]
    );
    return row?.value ?? null;
}

async function setLocalVersion(version: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
        'INSERT INTO prefs (key, value) VALUES (?, ?) '
        + 'ON CONFLICT(key) DO UPDATE SET '
        + 'value = excluded.value, '
        + "updated_at = datetime('now', 'localtime')",
        [VERSION_PREF_KEY, version]
    );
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

        const localVersion = await getLocalVersion();
        if (localVersion === versionRes.version) {
            markFirstSyncSettled();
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
        await setLocalVersion(catalog.version);
        markFirstSyncSettled();
        return { changed: true, version: catalog.version };
    } catch (err) {
        markFirstSyncSettled();
        console.warn(
            '[contentSync] sync failed:',
            (err as Error).message
        );
        throw err;
    }
}
