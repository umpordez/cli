import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import dirname from '#root/dirname.js';

const CATALOG_PATH = path.resolve(dirname, 'content', 'catalog.json');

const contentItem = z.looseObject({
    id: z.string(),
    type: z.string()
});

const catalogFile = z.object({
    items: z.array(contentItem).default([])
});

export type ContentItem = z.infer<typeof contentItem>;

export interface ContentCatalog {
    version: string;
    generatedAt: string;
    items: ContentItem[];
}

let _cache: ContentCatalog | null = null;

function loadFromDisk(): ContentCatalog {
    const raw = fs.readFileSync(CATALOG_PATH);
    const { items } = catalogFile.parse(JSON.parse(raw.toString('utf8')));

    const hash = crypto
        .createHash('sha256')
        .update(raw)
        .digest('hex')
        .slice(0, 16);

    return {
        version: hash,
        generatedAt: new Date().toISOString(),
        items
    };
}

export function getContentCatalog(): ContentCatalog {
    _cache ??= loadFromDisk();
    return _cache;
}

export function reloadContent(): ContentCatalog {
    _cache = loadFromDisk();
    return _cache;
}
