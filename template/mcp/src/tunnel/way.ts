import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { forgetAll } from './access.js';
import { savePrivate } from './files.js';

const way = z.object({
    via: z.string().optional(),
    url: z.string().optional(),
    openai: z.object({
        tunnel: z.string(), key: z.string(), write: z.boolean()
    }).optional()
});

export type Way = z.infer<typeof way>;
export type OpenAiWay = NonNullable<Way['openai']>;

export const appsFile = (folder: string): string =>
    path.join(folder, 'apps.json');

const wayFile = (folder: string): string => path.join(folder, 'way.json');

export function readWay(folder: string): Way {
    const file = wayFile(folder);
    if (!fs.existsSync(file)) {
        return {};
    }
    try {
        return way.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (err) {
        throw new Error(`${file} cannot be read. Fix it or delete it.`, {
            cause: err
        });
    }
}

export function saveWay(folder: string, next: Way): void {
    savePrivate(wayFile(folder), next);
}

export function forgetWay(
    folder: string
): { apps: number; hadKey: boolean } {
    const file = wayFile(folder);
    const hadKey = fs.existsSync(file)
        && fs.readFileSync(file, 'utf8').includes('"openai"');
    fs.rmSync(file, { force: true });
    return { apps: forgetAll(appsFile(folder)), hadKey };
}
