import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { z } from 'zod';
import logger from '#core/logger.js';
import { METADATA_PATH } from '../http.js';
import { errorText } from './files.js';

const FIRST_WAIT = 2000;
const LONGEST_WAIT = 60_000;
const TRIES = 5;
const PAUSE = 3000;
const PATIENCE = 15_000;
const KEPT = 64_000;

export interface Relay {
    to: string;
    port: number;
    listen: number;
    address: RegExp;
}

export const RELAYS: Record<string, Relay> = {
    'localhost.run': {
        to: 'nokey@localhost.run', port: 22, listen: 80,
        address: /https:\/\/[a-z0-9.-]+\.lhr\.(?:life|rocks)\b/g
    },
    pinggy: {
        to: 'mcp@a.pinggy.io', port: 443, listen: 0,
        address: /https:\/\/[a-z0-9.-]+\.pinggy-free\.link\b/g
    }
};

const metadata = z.object({ resource: z.string() });

const COMMON = [
    'BatchMode=yes', 'ExitOnForwardFailure=yes', 'ConnectTimeout=15',
    'ServerAliveInterval=30', 'ServerAliveCountMax=3', 'ControlMaster=no',
    'ControlPath=none', 'LogLevel=ERROR'
];

const asOptions = (options: string[]) =>
    options.flatMap(option => ['-o', option]);

export function serverArgs(to: string, port: number): string[] {
    return [
        '-N', '-T', '-a', '-x', ...asOptions(COMMON),
        '-R', `127.0.0.1:${port}:127.0.0.1:${port}`, '--', to
    ];
}

export function relayArgs(
    { to, port: sshPort, listen }: Relay, port: number, knownHosts: string
): string[] {
    return [
        '-F', 'none', '-T', '-a', '-x', '-p', `${sshPort}`,
        ...asOptions([
            ...COMMON, 'PubkeyAuthentication=no',
            'StrictHostKeyChecking=accept-new',
            `UserKnownHostsFile="${knownHosts}"`
        ]),
        '-R', `${listen}:127.0.0.1:${port}`, '--', to
    ];
}

export function addressIn(
    text: string, { address }: Relay
): string | undefined {
    return stripVTControlCharacters(text).match(address)?.at(-1);
}

export class Ssh {
    private child: ChildProcess | undefined;
    private wait = FIRST_WAIT;
    private heard = '';

    constructor(
        private readonly args: string[],
        private readonly hear?: (text: string) => void
    ) {}

    keepOpen(): void {
        process.on('exit', () => this.child?.kill());
        for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
            process.on(signal, () => process.exit());
        }
        this.open();
    }

    private open(): void {
        const since = Date.now();
        this.heard = '';
        this.child = spawn('ssh', this.args, {
            stdio: ['ignore', this.hear ? 'pipe' : 'ignore', 'inherit']
        });
        this.child.stdout?.on('data', chunk => this.listen(`${chunk}`));
        this.child.on('error', err => {
            logger.error(`{tunnel} ssh: ${err.message}`);
        });
        this.child.on('close', () => this.openAgain(Date.now() - since));
    }

    private listen(chunk: string): void {
        this.heard = (this.heard + chunk).slice(-KEPT);
        this.hear?.(this.heard);
    }

    private openAgain(lasted: number): void {
        this.wait = lasted > LONGEST_WAIT
            ? FIRST_WAIT
            : Math.min(this.wait * 2, LONGEST_WAIT);
        logger.error('{tunnel} ssh closed, trying again in '
            + `${this.wait / 1000} seconds`);
        setTimeout(() => this.open(), this.wait);
    }
}

export async function arrives(address: string): Promise<string | undefined> {
    let why = '';
    for (let tries = 0; tries < TRIES; tries++) {
        await sleep(PAUSE);
        try {
            const response = await fetch(
                `${address}${METADATA_PATH}`,
                { redirect: 'error', signal: AbortSignal.timeout(PATIENCE) }
            );
            const { resource } = metadata.parse(await response.json());
            if (resource === `${address}/mcp`) {
                return undefined;
            }
            why = 'another server answered';
        } catch (err) {
            why = errorText(err);
        }
    }
    return why;
}
