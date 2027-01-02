import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { z } from 'zod';
import logger from '#core/logger.js';
import { METADATA_PATH } from '../http.js';
import { errorText } from './files.js';

const FIRST_WAIT = 2000;
const MAX_WAIT = 60_000;
const MAX_TRIES = 5;
const PAUSE_BETWEEN_TRIES = 3000;
const CHECK_TIMEOUT = 15_000;
const MAX_OUTPUT_CHARS = 64_000;

export interface Relay {
    destination: string;
    sshPort: number;
    remotePort: number;
    addressPattern: RegExp;
}

export const RELAYS: Record<string, Relay> = {
    'localhost.run': {
        destination: 'nokey@localhost.run', sshPort: 22, remotePort: 80,
        addressPattern: /https:\/\/[a-z0-9.-]+\.lhr\.(?:life|rocks)\b/g
    },
    pinggy: {
        destination: 'mcp@a.pinggy.io', sshPort: 443, remotePort: 0,
        addressPattern: /https:\/\/[a-z0-9.-]+\.pinggy-free\.link\b/g
    }
};

const metadata = z.object({ resource: z.string() });

const COMMON_OPTIONS = [
    'BatchMode=yes', 'ExitOnForwardFailure=yes', 'ConnectTimeout=15',
    'ServerAliveInterval=30', 'ServerAliveCountMax=3', 'ControlMaster=no',
    'ControlPath=none', 'LogLevel=ERROR'
];

const asOptions = (options: string[]) =>
    options.flatMap(option => ['-o', option]);

export function serverArgs(to: string, port: number): string[] {
    return [
        '-N', '-T', '-a', '-x', ...asOptions(COMMON_OPTIONS),
        '-R', `127.0.0.1:${port}:127.0.0.1:${port}`, '--', to
    ];
}

export function relayArgs(
    { destination, sshPort, remotePort }: Relay,
    port: number,
    knownHosts: string
): string[] {
    return [
        '-F', 'none', '-T', '-a', '-x', '-p', `${sshPort}`,
        ...asOptions([
            ...COMMON_OPTIONS, 'PubkeyAuthentication=no',
            'StrictHostKeyChecking=accept-new',
            `UserKnownHostsFile="${knownHosts}"`
        ]),
        '-R', `${remotePort}:127.0.0.1:${port}`, '--', destination
    ];
}

export function addressIn(
    text: string, { addressPattern }: Relay
): string | undefined {
    return stripVTControlCharacters(text).match(addressPattern)?.at(-1);
}

export class SshTunnel {
    private sshProcess: ChildProcess | undefined;
    private retryDelay = FIRST_WAIT;
    private recentOutput = '';

    constructor(
        private readonly sshArgs: string[],
        private readonly onOutput?: (text: string) => void
    ) {}

    keepOpen(): void {
        process.on('exit', () => this.sshProcess?.kill());
        for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
            process.on(signal, () => process.exit());
        }
        this.connect();
    }

    private connect(): void {
        const since = Date.now();
        this.recentOutput = '';
        this.sshProcess = spawn('ssh', this.sshArgs, {
            stdio: ['ignore', this.onOutput ? 'pipe' : 'ignore', 'inherit']
        });
        this.sshProcess.stdout?.on('data', chunk => {
            this.keepOutput(`${chunk}`);
        });
        this.sshProcess.on('error', err => {
            logger.error(`{tunnel} ssh: ${err.message}`);
        });
        this.sshProcess.on('close', () => this.reconnect(Date.now() - since));
    }

    private keepOutput(chunk: string): void {
        this.recentOutput = (this.recentOutput + chunk)
            .slice(-MAX_OUTPUT_CHARS);
        this.onOutput?.(this.recentOutput);
    }

    private reconnect(lasted: number): void {
        this.retryDelay = lasted > MAX_WAIT
            ? FIRST_WAIT
            : Math.min(this.retryDelay * 2, MAX_WAIT);
        logger.error('{tunnel} ssh closed, trying again in '
            + `${this.retryDelay / 1000} seconds`);
        setTimeout(() => this.connect(), this.retryDelay);
    }
}

export async function findProblemAt(
    address: string
): Promise<string | null> {
    let problem = '';
    for (let tries = 0; tries < MAX_TRIES; tries++) {
        await sleep(PAUSE_BETWEEN_TRIES);
        try {
            const response = await fetch(`${address}${METADATA_PATH}`, {
                redirect: 'error',
                signal: AbortSignal.timeout(CHECK_TIMEOUT)
            });
            const { resource } = metadata.parse(await response.json());
            if (resource === `${address}/mcp`) {
                return null;
            }
            problem = 'another server answered';
        } catch (err) {
            problem = errorText(err);
        }
    }
    return problem;
}
