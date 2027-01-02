import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { forgetAll } from './grants.js';
import { savePrivate } from './files.js';

const savedTunnel = z.object({
    via: z.string().optional(),
    url: z.string().optional(),
    openai: z.object({
        tunnel: z.string(), key: z.string(), write: z.boolean()
    }).optional()
});

export type SavedTunnel = z.infer<typeof savedTunnel>;
export type SavedOpenAiTunnel = NonNullable<SavedTunnel['openai']>;

export const appsFile = (folder: string): string =>
    path.join(folder, 'apps.json');

const savedTunnelFile = (folder: string): string =>
    path.join(folder, 'way.json');

export function readSavedTunnel(folder: string): SavedTunnel {
    const file = savedTunnelFile(folder);
    if (!fs.existsSync(file)) {
        return {};
    }
    try {
        return savedTunnel.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (err) {
        throw new Error(`${file} cannot be read. Fix it or delete it.`, {
            cause: err
        });
    }
}

export function saveTunnel(folder: string, next: SavedTunnel): void {
    savePrivate(savedTunnelFile(folder), next);
}

export function forgetSavedTunnel(
    folder: string
): { apps: number; hadKey: boolean } {
    const file = savedTunnelFile(folder);
    const hadKey = fs.existsSync(file)
        && fs.readFileSync(file, 'utf8').includes('"openai"');
    fs.rmSync(file, { force: true });
    return { apps: forgetAll(appsFile(folder)), hadKey };
}
