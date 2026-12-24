import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import { setTimeout } from 'node:timers/promises';
import pg from 'pg';
import { saveConfig } from '#core/config.js';
import { connectionTo } from '#core/db.js';
import {
    ask, bold, choose, confirm, dim, mark, paint, spin
} from './terminal.js';

const CONTAINER = '{{PROJECT_SLUG}}-db';
const DOCKER_PORT = 40000 + Number('{{WEB_PORT}}') % 10000;
const VERSION = 18;
const SOCKET = 'postgres:///{{DB_NAME}}?host=/var/run/postgresql';
const READY_TRIES = 60;

export interface Found {
    platform: NodeJS.Platform;
    user: string;
    brew: boolean;
    formula: string;
    apt: boolean;
    server: boolean;
    docker: 'running' | 'stopped' | 'missing';
    container: boolean;
}

type Command = [string, ...string[]];

export interface Fix {
    label: string;
    commands: Command[];
    db?: string;
    env?: Record<string, string>;
    optional?: number;
}

function output(command: string, args: string[]): Promise<string | null> {
    return new Promise(resolve => {
        execFile(command, args, { timeout: 15_000 }, (err, stdout) => {
            resolve(err ? null : stdout.trim());
        });
    });
}

async function look(): Promise<Found> {
    const { platform } = process;
    const linux = platform === 'linux';
    const [brewed, apt, server, docker] = await Promise.all([
        platform === 'darwin' ? output('brew', ['list', '--formula']) : null,
        linux ? output('apt-get', ['--version']) : null,
        linux ? output('ls', ['/usr/lib/postgresql']) : null,
        output('docker', ['--version'])
    ]);
    const containers = docker === null
        ? null
        : await output('docker', ['ps', '-a', '--format', '{{.Names}}']);
    return {
        platform,
        user: os.userInfo().username,
        brew: brewed !== null,
        formula: (brewed ?? '').split('\n')
            .filter(name => /^postgresql(@\d+)?$/.test(name))
            .sort().pop() ?? '',
        apt: apt !== null,
        server: !!server,
        docker: docker === null
            ? 'missing'
            : containers === null ? 'stopped' : 'running',
        container: !!containers?.split('\n').includes(CONTAINER)
    };
}

function hostFix(found: Found, refused: boolean): Fix | null {
    const { platform, user, brew, formula, apt, server } = found;
    const linux = platform === 'linux';
    const role: Command = [
        'sudo', '-u', 'postgres', 'createuser', '--createdb', user
    ];

    if (refused && linux) {
        return {
            label: `Let your user "${user}" create databases`,
            commands: [role], db: SOCKET, optional: 0
        };
    }
    if (refused) {
        return null;
    }
    if (formula) {
        return {
            label: 'Start the PostgreSQL you have',
            commands: [['brew', 'services', 'start', formula]]
        };
    }
    if (brew) {
        return {
            label: 'Install PostgreSQL with Homebrew',
            commands: [
                ['brew', 'install', `postgresql@${VERSION}`],
                ['brew', 'services', 'start', `postgresql@${VERSION}`]
            ]
        };
    }
    if (linux && server) {
        return {
            label: 'Start the PostgreSQL you have',
            commands: [['sudo', 'systemctl', 'start', 'postgresql'], role],
            db: SOCKET, optional: 1
        };
    }
    if (linux && apt) {
        return {
            label: 'Install PostgreSQL with apt',
            commands: [
                ['sudo', 'apt-get', 'install', '-y', 'postgresql'],
                ['sudo', 'systemctl', 'enable', '--now', 'postgresql'],
                role
            ],
            db: SOCKET, optional: 2
        };
    }
    return null;
}

const START_CONTAINER: Fix = {
    label: 'Start the one {{PROJECT_SLUG}} made in Docker',
    commands: [['docker', 'start', CONTAINER]]
};

function newContainer(password: string): Fix {
    return {
        label: 'Run PostgreSQL in Docker',
        commands: [[
            'docker', 'run', '-d', '--name', CONTAINER,
            '--restart', 'unless-stopped',
            '-p', `127.0.0.1:${DOCKER_PORT}:5432`,
            '-v', '{{PROJECT_SLUG}}-data:/var/lib/postgresql',
            '-e', 'POSTGRES_PASSWORD',
            `postgres:${VERSION}`
        ]],
        env: { POSTGRES_PASSWORD: password },
        db: `postgres://postgres:${password}`
            + `@127.0.0.1:${DOCKER_PORT}/{{DB_NAME}}`
    };
}

export function fixesFor(
    found: Found, refused: boolean, password: string
): Fix[] {
    const onHost = hostFix(found, refused);
    const fixes = onHost ? [onHost] : [];

    if (found.docker !== 'running') {
        return fixes;
    }
    if (found.container) {
        return [START_CONTAINER, ...fixes];
    }
    return [...fixes, newContainer(password)];
}

function byHand({ platform, docker }: Found): string {
    const site = platform === 'darwin'
        ? 'Postgres.app, from https://postgresapp.com,'
        : `PostgreSQL, from https://www.postgresql.org/download/${
            platform === 'win32' ? 'windows/' : ''},`;
    return docker === 'stopped'
        ? 'Docker is installed but not running: open it, then try again.'
        : `You can also install ${site} and try again.`;
}

function run(
    [command, ...args]: Command, env?: Record<string, string>
): Promise<void> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            stdio: 'inherit', env: { ...process.env, ...env }
        });
        child.on('error', reject);
        child.on('close', code => code
            ? reject(new Error(`"${command}" ended with code ${code}`))
            : resolve());
    });
}

async function problem(url?: string): Promise<unknown> {
    const client = new pg.Client({
        ...connectionTo(url),
        connectionTimeoutMillis: 5000
    });
    client.on('error', err => console.warn('[db]', err.message));
    try {
        await client.connect();
        return null;
    } catch (err) {
        return (err as { code?: string }).code === '3D000' ? null : err;
    } finally {
        await client.end().catch(err => console.warn('[db]', err.message));
    }
}

export function isRefused(err: unknown): boolean {
    const { code = '', message = '' } = err as NodeJS.ErrnoException;
    return /^28/.test(code)
        || /password must be a string/.test(message);
}

export function isFixable(err: unknown): boolean {
    const { code = '' } = err as NodeJS.ErrnoException;
    return isRefused(err)
        || ['ECONNREFUSED', 'ENOENT', 'ENOTFOUND', 'ETIMEDOUT'].includes(code);
}

async function waitFor(url: string | undefined): Promise<unknown> {
    let last = await problem(url);
    for (let at = 1; at < READY_TRIES && last && !isRefused(last); at++) {
        await setTimeout(1000);
        last = await problem(url);
    }
    return last;
}

export async function setUpDatabase(
    first: unknown, saved?: string
): Promise<string | undefined> {
    console.log('');
    console.log(`${bold('{{PROJECT_SLUG}}')} keeps its data in PostgreSQL,`
        + ' a database on this computer.');
    let err = first;
    let url = saved;

    for (;;) {
        const refused = isRefused(err);
        console.log(`${mark('warn')} ${refused
            ? `It is running, but did not let you in: ${(err as Error).message}`
            : 'It is not answering.'}`);

        const found = await look();
        const fixes = fixesFor(
            found, refused, crypto.randomBytes(18).toString('hex')
        );
        if (!fixes.length) {
            console.log(byHand(found));
        }
        const picked = await choose('What should I do?', [
            ...fixes.map(fix => ({
                label: fix.label,
                hint: fix.commands.map(one => one.join(' ')).join(' && '),
                starts: true,
                act: async () => {
                    for (const [at, command] of fix.commands.entries()) {
                        console.log(dim(`$ ${command.join(' ')}`));
                        try {
                            await run(command, fix.env);
                        } catch (error) {
                            if (at !== fix.optional) {
                                throw error;
                            }
                        }
                    }
                    return fix.db ?? url;
                }
            })),
            {
                label: 'Use another one: type its address',
                hint: 'postgres://user:password@localhost/{{DB_NAME}}',
                starts: false,
                act: async () => await ask('Address: ') || url
            },
            {
                label: 'Try again', hint: '', starts: false,
                act: async () => url
            },
            {
                label: 'Leave', hint: '', starts: false,
                act: async () => process.exit(1)
            }
        ]);

        if (picked.starts) {
            console.log('');
            console.log('This runs on your computer:');
            for (const line of picked.hint.split(' && ')) {
                console.log(`  ${paint('cyan', `$ ${line}`)}`);
            }
            if (!await confirm('Go ahead?')) {
                continue;
            }
        }

        try {
            const next = await picked.act();
            const waiting = spin('Waiting for it to answer');
            try {
                err = await (picked.starts ? waitFor(next) : problem(next));
            } finally {
                waiting.stop();
            }
            url = next;
        } catch (error) {
            console.log(paint('red', (error as Error).message));
            continue;
        }
        if (!err) {
            if (url !== saved) {
                const file = saveConfig({ db: url });
                console.log(dim(`Address saved in ${file}`));
            }
            console.log(`${mark('ok')} PostgreSQL is answering.`);
            return url;
        }
    }
}
