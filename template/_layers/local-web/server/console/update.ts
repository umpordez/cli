import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { fileFor, writeFileFor } from '#core/config.js';
import { env } from '#core/env.js';
import logger from '#core/logger.js';
import { PACKAGE, VERSION } from '#core/package.js';
import dirname from '#core/dirname.js';

const LATEST_URL = `https://registry.npmjs.org/${PACKAGE}/latest`;
const CHECK_INTERVAL = 24 * 60 * 60 * 1000;

const cache = z.object({ latest: z.string(), checked: z.number() });
const answer = z.object({ version: z.string() });

export const isInstalled = (): boolean =>
    dirname.split(path.sep).includes('node_modules');

export const HOW_TO_UPDATE = `npx ${PACKAGE}@latest, or `
    + `npm install -g ${PACKAGE}`;

const numbersOf = (version: string): number[] =>
    version.split('.').map(Number);

export function isNewer(one: string, than: string): boolean {
    const a = numbersOf(one);
    const b = numbersOf(than);
    if ([...a, ...b].some(Number.isNaN)) {
        return false;
    }
    for (let at = 0; at < 3; at++) {
        if ((a[at] ?? 0) !== (b[at] ?? 0)) {
            return (a[at] ?? 0) > (b[at] ?? 0);
        }
    }
    return false;
}

export async function latestVersion(): Promise<string | null> {
    try {
        const response = await fetch(LATEST_URL, {
            signal: AbortSignal.timeout(3000)
        });
        return answer.parse(await response.json()).version;
    } catch (err) {
        if (env.debug) {
            logger.error('{update} npm did not answer', err);
        }
        return null;
    }
}

export function updateNotice(): string | null {
    if (env.noUpdateCheck || !process.stdout.isTTY || !isInstalled()) {
        return null;
    }
    const file = fileFor('update.json');
    let known = { latest: VERSION, checked: 0 };
    try {
        if (fs.existsSync(file)) {
            known = cache.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
        }
    } catch (err) {
        if (env.debug) {
            logger.error('{update} cache ignored', err);
        }
    }
    if (Date.now() - known.checked > CHECK_INTERVAL) {
        void latestVersion().then(latest => {
            writeFileFor('update.json', JSON.stringify({
                latest: latest ?? known.latest, checked: Date.now()
            }));
        }).catch(err => logger.error('{update} not saved', err));
    }
    return isNewer(known.latest, VERSION)
        ? `${PACKAGE} ${known.latest} is out, this is ${VERSION}. `
            + HOW_TO_UPDATE
        : null;
}
