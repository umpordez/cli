import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { APP, fileFor, readConfig } from '#core/config.js';
import { connectionTo, one } from '#core/db.js';
import { PIECES } from '#apps/pieces.js';
import { PACKAGE, VERSION } from '#core/package.js';
import dirname from '#core/dirname.js';
import { isRefused } from './database-setup.js';
import { count } from './format.js';
import { dim, mark, type State } from './style.js';
import {
    HOW_TO_UPDATE, isInstalled, isNewer, latestVersion
} from './update.js';

export interface Check {
    name: string;
    state: State;
    text: string;
    fix?: string;
}

export const MIN_NODE = [22, 12];

export function nodeCheck(version = process.versions.node): Check {
    const [major = 0, minor = 0] = version.split('.').map(Number);
    const [needMajor = 0, needMinor = 0] = MIN_NODE;
    const isEnough = major > needMajor
        || (major === needMajor && minor >= needMinor);
    return {
        name: 'Node.js',
        state: isEnough ? 'ok' : 'fail',
        text: version,
        ...!isEnough && {
            fix: `{{PROJECT_SLUG}} needs ${MIN_NODE.join('.')} or newer: `
                + 'https://nodejs.org'
        }
    };
}

export function whereIs(url?: string): string {
    if (!url) {
        return `"{{DB_NAME}}" on ${process.env.PGHOST || 'localhost'}`;
    }
    try {
        const { hostname, port, pathname, searchParams } = new URL(url);
        const host = hostname || searchParams.get('host') || 'localhost';
        const name = decodeURIComponent(pathname.slice(1)) || '{{DB_NAME}}';
        return `"${name}" on ${host}${port ? `:${port}` : ''}`;
    } catch (err) {
        if (!(err instanceof TypeError || err instanceof URIError)) {
            throw err;
        }
        return 'an address that cannot be read';
    }
}

async function migrationsCheck(db: Knex): Promise<Check> {
    const name = 'Tables';
    const files = fs.readdirSync(path.join(dirname, 'migrations'))
        .filter(file => file.endsWith('.sql'));
    let ran: string[];
    try {
        ran = await db('knex_migrations').pluck('name');
    } catch (err) {
        if ((err as { code?: string }).code !== '42P01') {
            throw err;
        }
        return {
            name, state: 'off', text: 'none yet: the next start creates them'
        };
    }
    const waiting = files.filter(file => !ran.includes(file)).length;
    if (ran.some(file => !files.includes(file))) {
        return {
            name, state: 'fail',
            text: 'made by a newer {{PROJECT_SLUG}} than this one',
            fix: 'Update it, then try again'
        };
    }
    return waiting
        ? {
            name, state: 'warn',
            text: `${waiting} of ${files.length} changes to apply`,
            fix: 'The next start applies them: {{PROJECT_SLUG}}'
        }
        : {
            name, state: 'ok',
            text: `up to date, ${count(files.length, 'migration')}`
        };
}

export async function whoIsOn(port: number): Promise<'us' | 'other' | null> {
    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
            signal: AbortSignal.timeout(2000)
        });
        const { app } = await response.json() as { app?: string };
        return app === APP ? 'us' : 'other';
    } catch (err) {
        const { code } = (err as { cause?: { code?: string } }).cause ?? {};
        return code === 'ECONNREFUSED' ? null : 'other';
    }
}

async function siteCheck(port: number): Promise<Check> {
    const name = 'Site';
    const who = await whoIsOn(port);
    if (who === 'us') {
        return { name, state: 'ok', text: `open at http://localhost:${port}` };
    }
    return who
        ? {
            name, state: 'warn',
            text: `port ${port} is taken by another program`,
            fix: 'Use another one: {{PROJECT_SLUG}} --port 6000'
        }
        : {
            name, state: 'off',
            text: 'closed. To open it: {{PROJECT_SLUG}}'
        };
}

async function versionCheck(isOffline: boolean): Promise<Check> {
    const name = '{{PROJECT_SLUG}}';
    const latest = isOffline || !isInstalled() ? null : await latestVersion();
    return latest && isNewer(latest, VERSION)
        ? {
            name, state: 'warn',
            text: `${VERSION}, and ${PACKAGE} ${latest} is out`,
            fix: `Update: ${HOW_TO_UPDATE}`
        }
        : { name, state: 'ok', text: VERSION + (latest ? ', the newest' : '') };
}

function configCheck(
    given?: string
): Check & { url?: string | undefined } {
    const name = 'Database';
    try {
        const saved = readConfig().db;
        const url = given || saved;
        const place = saved
            ? `from ${fileFor('config.json')}`
            : 'the usual place';
        return {
            name, state: 'ok', url,
            text: `${whereIs(url)}, ${given
                ? 'from --db or the environment'
                : place}`
        };
    } catch (err) {
        return { name, state: 'fail', text: (err as Error).message };
    }
}

const pieceChecks = (db: Knex | null): Promise<Check[]> =>
    Promise.all(PIECES.flatMap(piece => piece.check?.(db) ?? []));

export async function examine({ given, port, isOffline }: {
    given?: string | undefined;
    port: number;
    isOffline: boolean;
}): Promise<Check[]> {
    const { url, ...address } = configCheck(given);
    const checks = [nodeCheck(), await versionCheck(isOffline), address];
    if (address.state === 'fail') {
        return checks;
    }

    const name = 'PostgreSQL';
    try {
        const client = new pg.Client({
            ...connectionTo(url), connectionTimeoutMillis: 5000
        });
        try {
            await client.connect();
            const { rows } = await client.query<{
                version: string;
            }>("SELECT current_setting('server_version') AS version");
            const { version } = one(rows);
            checks.push({
                name, state: 'ok',
                text: `answers, version ${version.split(' ')[0]}`
            });
        } finally {
            await client.end()
                .catch(err => console.warn('{db}', err.message));
        }
    } catch (err) {
        const { code, message } = err as NodeJS.ErrnoException;
        checks.push(code === '3D000'
            ? {
                name, state: 'off',
                text: 'answers, and the database is not there yet',
                fix: 'The next start creates it: {{PROJECT_SLUG}}'
            }
            : {
                name, state: 'fail',
                text: isRefused(err)
                    ? `did not let you in: ${message}`
                    : `is not answering (${code || message})`,
                fix: 'Run "{{PROJECT_SLUG}} setup" in a terminal: it '
                    + 'helps to start or install one'
            });
        return [
            ...checks, await siteCheck(port), ...await pieceChecks(null)
        ];
    }

    const db = knex({ client: 'pg', connection: connectionTo(url) });
    try {
        checks.push(await migrationsCheck(db), await siteCheck(port));
        return [...checks, ...await pieceChecks(db)];
    } finally {
        await db.destroy();
    }
}

export function checkLines(checks: Check[]): string[] {
    const wide = Math.max(...checks.map(({ name }) => name.length));
    return checks.flatMap(({ name, state, text, fix }) => [
        `  ${mark(state)} ${name.padEnd(wide)}  ${text}`,
        ...fix ? [dim(`    ${' '.repeat(wide)}  ${fix}`)] : []
    ]);
}
