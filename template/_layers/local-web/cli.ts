#!/usr/bin/env node

import { parseArgs } from 'node:util';
import knex, { type Knex } from 'knex';
import open from 'open';
import { startServer } from './server/apps/api/app.js';
import { readConfig } from './server/core/config.js';
import { canAsk } from './server/console/ask.js';
import { checkLines, examine, whereIs } from './server/console/checks.js';
import { closest } from './server/console/closest.js';
import {
    isFixable, setUpDatabase
} from './server/console/database-setup.js';
import { readStatus, statusLines } from './server/console/status.js';
import { spin } from './server/console/spinner.js';
import {
    bold, dim, mark, paint
} from './server/console/style.js';
import { updateNotice } from './server/console/update.js';
import { connectionTo, openDatabase } from './server/core/db.js';
import { env } from './server/core/env.js';
import logger from './server/core/logger.js';
import { EXTRAS } from './server/extras.js';
import { Launcher, type App } from './server/launch.js';
import { DESCRIPTION, VERSION } from './server/core/package.js';

const DB_ENV = '{{ENV_PREFIX}}_DATABASE_URL';
const PORT_ENV = '{{ENV_PREFIX}}_PORT';
const HAS_APPS = EXTRAS.some(({ blocked }) => blocked);
const COMMANDS = [
    ...HAS_APPS ? ['site'] : [], 'setup', 'status', 'doctor', 'help', ...EXTRAS.map(({ name }) => name)
];
const BAD_USAGE = 2;

const help = (): string => `${bold(`{{PROJECT_SLUG}} ${VERSION}`)}
${DESCRIPTION && `${DESCRIPTION}\n`}
${bold('Usage')}
  {{PROJECT_SLUG}} [command] [options]

${bold('Commands')}
  {{PROJECT_SLUG}}          open the app in the browser${HAS_APPS ? `
  {{PROJECT_SLUG}} site     only the site, in this terminal` : ''}
  {{PROJECT_SLUG}} setup    get the database ready, and open nothing
  {{PROJECT_SLUG}} status   where things stand, with nothing started
  {{PROJECT_SLUG}} doctor   check all that it needs, and change nothing
${EXTRAS.map(({ name, about }) =>
    `  {{PROJECT_SLUG}} ${name.padEnd(9)}${about}\n`).join('')}
${bold('Options')}
  --port <port>   default {{WEB_PORT}}, also read from ${PORT_ENV}
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}
                  default: "{{DB_NAME}}" on localhost, created if missing.
                  If there is no PostgreSQL, it helps you install one
  --no-open       don't open the browser
  --json          with status and doctor: the same, for a program to read
  -v, --version
  -h, --help
`;

function readFlags() {
    return parseArgs({
        allowNegative: true,
        allowPositionals: true,
        options: {
            port: { type: 'string', default: env.port },
            db: { type: 'string', default: env.database },
            open: { type: 'boolean', default: true },
            json: { type: 'boolean', default: false },
            dev: { type: 'boolean', default: false },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' },
            ...Object.fromEntries(EXTRAS.flatMap(({ flags = [] }) => flags)
                .map(flag => [flag, { type: 'boolean' as const }])),
            ...Object.fromEntries(EXTRAS.flatMap(({ values = [] }) => values)
                .map(value => [value, { type: 'string' as const }]))
        }
    });
}

function reasonOf(err: unknown, port?: string): string | undefined {
    const { code, message } = err as NodeJS.ErrnoException;
    switch (code) {
        case 'EADDRINUSE':
            return `Port ${port} is in use. Is it already running? `
                + 'Otherwise pick another one with --port.';
        case 'ECONNREFUSED':
        case 'ENOTFOUND':
        case 'ETIMEDOUT':
            return 'PostgreSQL is not answering. Start it, or point to '
                + `another one with --db or ${DB_ENV}. Run `
                + '"{{PROJECT_SLUG}} setup" in a terminal, without --db, '
                + 'to get help with it.';
        case '28P01':
        case '28000':
            return `PostgreSQL refused the login: ${message}\n`
                + 'Use --db postgres://user:password@localhost/{{DB_NAME}}';
        case '42501':
            return `PostgreSQL did not allow it: ${message}\n`
                + 'Your user has to own the database. Create it with '
                + '"createdb {{DB_NAME}}", or point to one you own with '
                + '--db.';
        case 'ERR_INVALID_URL':
            return 'That is not the address of a database. It looks like '
                + 'postgres://user:password@localhost/{{DB_NAME}}';
        case 'ERR_SOCKET_BAD_PORT':
            return `"${port}" is not a port. Use a number, like `
                + '--port 6000.';
        case 'notSetUp':
            return '{{PROJECT_SLUG}} has not run with this database yet, '
                + 'or an update is waiting. Run "{{PROJECT_SLUG}}" once.';
        default:
            return undefined;
    }
}

function refuse(message: string): never {
    console.error(`${paint('red', message, process.stderr)}\n`
        + 'To see what there is: {{PROJECT_SLUG}} --help');
    process.exit(BAD_USAGE);
}

async function connect(
    given?: string
): Promise<{ db: Knex; url: string | undefined }> {
    const url = given || readConfig().db;
    try {
        return { db: await openDatabase(url), url };
    } catch (err) {
        if (given || !canAsk() || !isFixable(err)) {
            throw err;
        }
        const fixed = await setUpDatabase(err, url);
        return { db: await openDatabase(fixed), url: fixed };
    }
}

function look(url: string | undefined): Knex {
    return knex({
        client: 'pg',
        connection: connectionTo(url),
        log: { warn() {}, error() {} }
    });
}

function unready(err: unknown): unknown {
    const { code = '' } = err as { code?: string };
    return ['3D000', '42P01', '42703'].includes(code)
        ? Object.assign(new Error(code), { code: 'notSetUp' })
        : err;
}

async function peek<T>(
    given: string | undefined, read: (db: Knex) => Promise<T>
): Promise<T> {
    const db = look(given || readConfig().db);
    try {
        return await read(db);
    } catch (err) {
        throw unready(err);
    } finally {
        await db.destroy();
    }
}

async function doctor(
    flags: { db?: string; port: string; json: boolean }
): Promise<void> {
    const checking = spin('Looking');
    const checks = await examine({
        given: flags.db,
        port: Number(flags.port),
        isOffline: env.noUpdateCheck
    }).finally(() => checking.stop());
    const failed = checks.filter(({ state }) => state === 'fail').length;
    const warned = checks.filter(({ state }) => state === 'warn').length;

    if (flags.json) {
        console.log(JSON.stringify({
            ok: !failed, version: VERSION, checks
        }, null, 4));
    } else {
        const verdict = warned
            ? '  It runs. Look at what is marked with "!".'
            : '  Nothing to fix.';
        console.log(['', ...checkLines(checks), '', failed
            ? `  ${bold(`${failed} to fix`)} before {{PROJECT_SLUG}} can run.`
            : verdict, ''].join('\n'));
    }
    process.exitCode = failed ? 1 : 0;
}

async function status(
    flags: { db?: string; port: string; json: boolean }
): Promise<void> {
    const [now, ...more] = await peek(flags.db, db => Promise.all([
        readStatus(db, Number(flags.port)),
        ...EXTRAS.flatMap(extra => extra.status?.(db) ?? [])
    ]));
    console.log(flags.json
        ? JSON.stringify(
            Object.assign(now, ...more.map(({ json }) => json)), null, 4
        )
        : [
            '', ...statusLines(now), ...more.flatMap(({ lines }) => lines), ''
        ].join('\n'));
}

async function setup(given?: string): Promise<void> {
    const { db, url } = await connect(given);
    await db.destroy();
    console.log(['', ...checkLines([{
        name: 'Database', state: 'ok',
        text: `${whereIs(url)}, with its tables up to date`
    }]), '', dim('  To open the app: {{PROJECT_SLUG}}'), ''].join('\n'));
}

async function main(): Promise<void> {
    let parsed: ReturnType<typeof readFlags>;
    try {
        parsed = readFlags();
    } catch (err) {
        const [first = ''] = (err as Error).message.split('. ');
        refuse(first.replace(/\.?$/, '.'));
    }
    const { values: flags, positionals: [command] } = parsed;
    const extra = EXTRAS.find(({ name }) => name === command);
    if (flags.help || command === 'help') {
        console.log(extra?.help?.() ?? help());
        return;
    }
    if (flags.version) {
        console.log(VERSION);
        return;
    }

    if (command && !COMMANDS.includes(command)) {
        const meant = closest(command, COMMANDS);
        refuse(`Unknown command "${command}".`
            + (meant ? ` Did you mean "{{PROJECT_SLUG}} ${meant}"?` : ''));
    }

    try {
        if (command === 'doctor') {
            return await doctor(flags);
        }
        if (command === 'status') {
            return await status(flags);
        }
        if (command === 'setup') {
            return await setup(flags.db);
        }

        if (extra) {
            const url = flags.db || readConfig().db;
            const given = flags as Record<string, unknown>;
            return await extra.run(
                extra.looks
                    ? { db: look(url), url }
                    : await connect(flags.db),
                {
                    flags: Object.fromEntries((extra.flags ?? []).map(flag => [
                        flag, !!given[flag]
                    ])),
                    values: Object.fromEntries((extra.values ?? []).map(
                        value => [value, given[value] as string | undefined]
                    )),
                    explain(err) {
                        const known = unready(err) as { code?: string };
                        const reason = reasonOf(known);
                        return reason && `${known.code}: ${reason}`;
                    }
                }
            ).catch((err: unknown) => {
                throw unready(err);
            });
        }
        const opened = await connect(flags.db);

        const others = command === 'site' ? [] : EXTRAS.flatMap(
            ({ name, blocked }): App[] => blocked
                ? [{ name, args: [name], blocked: () => blocked(opened) }]
                : []
        );
        if (others.length) {
            const launcher = new Launcher(
                opened.url ? { [DB_ENV]: opened.url } : {}
            );
            process.exit(await launcher.launch([
                'site', '--port', flags.port,
                ...flags.dev ? ['--dev'] : [],
                ...flags.open ? [] : ['--no-open']
            ], others));
        }

        const { port } = await startServer({
            db: opened.db, port: Number(flags.port), dev: flags.dev
        });
        const address = `http://localhost:${port}`;
        const opening = flags.open ? open(address) : null;

        const notice = flags.dev ? null : updateNotice();
        console.log([
            '',
            `  ${bold('{{PROJECT_SLUG}}')} ${dim(VERSION)}`
                + `  ${paint('cyan', address)}`,
            '',
            ...notice ? [`  ${mark('warn')} ${notice}`, ''] : [],
            dim('  Ctrl+C to stop'),
            ''
        ].join('\n'));
        await opening;
    } catch (err) {
        if (env.debug) {
            logger.error('{cli}', err);
        }
        const reason = reasonOf(err, flags.port) ?? (err as Error).message;
        console.error(paint('red', reason, process.stderr));
        process.exit(1);
    }
}

main().catch(err => {
    console.error(paint('red', err.message, process.stderr));
    process.exit(1);
});
