import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import { setTimeout } from 'node:timers/promises';
import pg from 'pg';
import { saveConfig } from '#core/config.js';
import { connectionTo } from '#core/db.js';
import { ask, choose, confirm } from './ask.js';
import { spin } from './spinner.js';
import { bold, dim, mark, paint } from './style.js';

const CONTAINER = '{{PROJECT_SLUG}}-db';
const DOCKER_PORT = 40000 + Number('{{WEB_PORT}}') % 10000;
const VERSION = 18;
const SOCKET = 'postgres:///{{DB_NAME}}?host=/var/run/postgresql';
const MAX_READY_TRIES = 60;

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

function dockerState(
    docker: string | null, containers: string | null
): Found['docker'] {
    if (docker === null) {
        return 'missing';
    }
    return containers === null ? 'stopped' : 'running';
}

async function inspectSystem(): Promise<Found> {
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
        docker: dockerState(docker, containers),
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

function installHint({ platform, docker }: Found): string {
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

async function findProblem(url?: string): Promise<unknown> {
    const client = new pg.Client({
        ...connectionTo(url),
        connectionTimeoutMillis: 5000
    });
    client.on('error', err => console.warn('{db}', err.message));
    try {
        await client.connect();
        return null;
    } catch (err) {
        return (err as { code?: string }).code === '3D000' ? null : err;
    } finally {
        await client.end().catch(err => console.warn('{db}', err.message));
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

async function waitUntilReady(url: string | undefined): Promise<unknown> {
    let last = await findProblem(url);
    for (
        let tries = 1;
        tries < MAX_READY_TRIES && last && !isRefused(last);
        tries++
    ) {
        await setTimeout(1000);
        last = await findProblem(url);
    }
    return last;
}

async function runFix({ commands, env, optional }: Fix): Promise<void> {
    for (const [step, command] of commands.entries()) {
        console.log(dim(`$ ${command.join(' ')}`));
        try {
            await run(command, env);
        } catch (err) {
            if (step !== optional) {
                throw err;
            }
        }
    }
}

interface Choice {
    label: string;
    hint: string;
    starts: boolean;
    act: () => Promise<string | undefined>;
}

type Tried = { failed: string } | { err: unknown; url: string | undefined };

async function tryFix({ starts, act }: Choice): Promise<Tried> {
    try {
        const url = await act();
        const waiting = spin('Waiting for it to answer');
        try {
            const err = await (starts ? waitUntilReady(url) : findProblem(url));
            return { err, url };
        } finally {
            waiting.stop();
        }
    } catch (err) {
        return { failed: (err as Error).message };
    }
}

export async function setUpDatabase(
    first: unknown, saved?: string
): Promise<string | undefined> {
    console.log('');
    console.log(`${bold('{{PROJECT_SLUG}}')} keeps its data in PostgreSQL,`
        + ' a database on this computer.');
    return fixDatabase(first, saved, saved);
}

function listChoices(fixes: Fix[], url: string | undefined): Choice[] {
    return [
        ...fixes.map(fix => ({
            label: fix.label,
            hint: fix.commands.map(one => one.join(' ')).join(' && '),
            starts: true,
            act: async () => {
                await runFix(fix);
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
    ];
}

function confirmFix({ hint }: Choice): Promise<boolean> {
    console.log('');
    console.log('This runs on your computer:');
    for (const line of hint.split(' && ')) {
        console.log(`  ${paint('cyan', `$ ${line}`)}`);
    }
    return confirm('Go ahead?');
}

async function fixDatabase(
    err: unknown, url: string | undefined, saved: string | undefined
): Promise<string | undefined> {
    const refused = isRefused(err);
    console.log(`${mark('warn')} ${refused
        ? `It is running, but did not let you in: ${(err as Error).message}`
        : 'It is not answering.'}`);

    const found = await inspectSystem();
    const fixes = fixesFor(
        found, refused, crypto.randomBytes(18).toString('hex')
    );
    if (!fixes.length) {
        console.log(installHint(found));
    }
    const picked = await choose(
        'What should I do?', listChoices(fixes, url)
    );
    if (picked.starts && !await confirmFix(picked)) {
        return fixDatabase(err, url, saved);
    }

    const tried = await tryFix(picked);
    if ('failed' in tried) {
        console.log(paint('red', tried.failed));
        return fixDatabase(err, url, saved);
    }
    if (tried.err) {
        return fixDatabase(tried.err, tried.url, saved);
    }
    if (tried.url !== saved) {
        const file = saveConfig({ db: tried.url });
        console.log(dim(`Address saved in ${file}`));
    }
    console.log(`${mark('ok')} PostgreSQL is answering.`);
    return tried.url;
}
