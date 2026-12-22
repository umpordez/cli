import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { APP } from '../app.js';
import { fileFor, readConfig } from '../config.js';
import { connectionTo } from '../db.js';
import { EXTRAS } from '../extras.js';
import { PACKAGE, ROOT, VERSION } from '../root.js';
import { isRefused } from './database-setup.js';
import { count, dim, mark, type State } from './terminal.js';
import {
    HOW_TO_UPDATE, isInstalled, isNewer, latestVersion
} from './update.js';

// The `doctor` command: looks at everything a run needs and changes
// nothing. So it does not go through openDatabase(), which creates
// what is missing: it reads what is there.

/** One thing looked at, and what to do when it is not fine. */
export interface Check {
    name: string;
    state: State;
    text: string;
    fix?: string;
}

/** The oldest Node it runs on: the same as `engines` in package.json. */
export const NODE = [22, 12];

export function nodeCheck(version = process.versions.node): Check {
    const [major, minor] = version.split('.').map(Number);
    const isEnough = major > NODE[0] || (major === NODE[0] && minor >= NODE[1]);
    return {
        name: 'Node.js',
        state: isEnough ? 'ok' : 'fail',
        text: version,
        ...!isEnough && {
            fix: `{{PROJECT_SLUG}} needs ${NODE.join('.')} or newer: `
                + 'https://nodejs.org'
        }
    };
}

/** Where the database is, in words, with no password. */
export function whereIs(url?: string): string {
    if (!url) {
        return `"{{DB_NAME}}" on ${process.env.PGHOST || 'localhost'}`;
    }
    try {
        const { hostname, port, pathname, searchParams } = new URL(url);
        const host = hostname || searchParams.get('host') || 'localhost';
        const name = decodeURIComponent(pathname.slice(1)) || '{{DB_NAME}}';
        return `"${name}" on ${host}${port ? `:${port}` : ''}`;
    } catch {
        // Said when it fails to open, by explain() in cli.ts.
        return 'an address that cannot be read';
    }
}

/** The migrations of this version that the database does not have. */
async function migrationsCheck(db: Knex): Promise<Check> {
    const name = 'Tables';
    const files = fs.readdirSync(path.join(ROOT, 'migrations'))
        .filter(file => file.endsWith('.sql'));
    let ran: string[];
    try {
        ran = await db('knex_migrations').pluck('name');
    } catch (err) {
        // 42P01: there is no such table.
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

/** Who answers on the port of the site: this app, another, nobody. */
export async function whoIsOn(port: number): Promise<'us' | 'other' | null> {
    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
            signal: AbortSignal.timeout(2000)
        });
        const { app } = await response.json() as { app?: string };
        return app === APP ? 'us' : 'other';
    } catch (err) {
        const { code } = (err as { cause?: { code?: string } }).cause ?? {};
        // Anything else answered, and not as this app does.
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

function configCheck(given?: string): Check & { url?: string } {
    const name = 'Database';
    try {
        const saved = readConfig().db;
        const url = given || saved;
        return {
            name, state: 'ok', url,
            text: `${whereIs(url)}, ${given
                ? 'from --db or the environment'
                : saved ? `from ${fileFor('config.json')}` : 'the usual place'}`
        };
    } catch (err) {
        return { name, state: 'fail', text: (err as Error).message };
    }
}

const extraChecks = (db: Knex | null): Promise<Check[]> =>
    Promise.all(EXTRAS.map(extra => extra.check(db)));

/**
 * Every check, in the order a run needs them. The ones that need the
 * database are left out when it cannot be opened.
 */
export async function examine({ given, port, isOffline }: {
    /** The address from --db or the environment. */
    given?: string;
    /** Of the site. */
    port: number;
    /** Do not ask npm for the newest version. */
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
            const { rows: [{ version }] } = await client.query<{
                version: string;
            }>("SELECT current_setting('server_version') AS version");
            checks.push({
                name, state: 'ok',
                text: `answers, version ${version.split(' ')[0]}`
            });
        } finally {
            await client.end()
                .catch(err => console.warn('[db]', err.message));
        }
    } catch (err) {
        const { code, message } = err as NodeJS.ErrnoException;
        // 3D000: the server is fine, and has no such database.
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
            ...checks, await siteCheck(port), ...await extraChecks(null)
        ];
    }

    const db = knex({ client: 'pg', connection: connectionTo(url) });
    try {
        checks.push(await migrationsCheck(db), await siteCheck(port));
        return [...checks, ...await extraChecks(db)];
    } finally {
        await db.destroy();
    }
}

/** The checks as lines, each fix under what it fixes. */
export function checkLines(checks: Check[]): string[] {
    const wide = Math.max(...checks.map(({ name }) => name.length));
    return checks.flatMap(({ name, state, text, fix }) => [
        `  ${mark(state)} ${name.padEnd(wide)}  ${text}`,
        ...fix ? [dim(`    ${' '.repeat(wide)}  ${fix}`)] : []
    ]);
}
