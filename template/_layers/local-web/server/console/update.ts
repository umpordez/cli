import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { fileFor, writeFileFor } from '../config.js';
import { env } from '../env.js';
import { PACKAGE, ROOT, VERSION } from '../root.js';

// Tells when npm has a newer version. It never makes a command wait: it
// says what the last run found out, and asks again once a day, after
// the browser is open.

const REGISTRY = `https://registry.npmjs.org/${PACKAGE}/latest`;
const EVERY = 24 * 60 * 60 * 1000;

const cache = z.object({ latest: z.string(), checked: z.number() });
const answer = z.object({ version: z.string() });

/**
 * It came from npm, and not from a folder with the code: only then the
 * package of this name over there is known to be this one.
 */
export const isInstalled = (): boolean =>
    ROOT.split(path.sep).includes('node_modules');

export const HOW_TO_UPDATE = `npx ${PACKAGE}@latest, or `
    + `npm install -g ${PACKAGE}`;

/** "0.10.0" is newer than "0.9.2". A beta is not compared. */
export function isNewer(one: string, than: string): boolean {
    const [a, b] = [one, than].map(version => version.split('.').map(Number));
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

/** What npm has now, or null when it cannot say. */
export async function latestVersion(): Promise<string | null> {
    try {
        const response = await fetch(REGISTRY, {
            signal: AbortSignal.timeout(3000)
        });
        return answer.parse(await response.json()).version;
    } catch (err) {
        // No network is not a problem of this app.
        if (env.debug) {
            console.error('[update] npm did not answer', err);
        }
        return null;
    }
}

/**
 * The line to show when there is a newer version, from what an earlier
 * run saved. Sets off the next look in the background.
 */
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
        // A broken cache is written again below.
        if (env.debug) {
            console.error('[update] cache ignored', err);
        }
    }
    if (Date.now() - known.checked > EVERY) {
        void latestVersion().then(latest => {
            writeFileFor('update.json', JSON.stringify({
                latest: latest ?? known.latest, checked: Date.now()
            }));
        }).catch(err => console.error('[update] not saved', err));
    }
    return isNewer(known.latest, VERSION)
        ? `${PACKAGE} ${known.latest} is out, this is ${VERSION}. `
            + HOW_TO_UPDATE
        : null;
}
