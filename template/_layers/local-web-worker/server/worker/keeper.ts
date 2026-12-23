import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileFor } from '../config.js';
import { currentBuild } from './build.js';
import type { Health, Worker } from './client.js';
import { PORT_ENV } from './env.js';

const CHECK_EVERY = 15_000;
const START_TIMEOUT = 30_000;

export const ATTACHED_ENV = '{{ENV_PREFIX}}_WORKER_ATTACHED';

export function verdict(
    health: Health | null, build: string, isSettled: boolean
): 'start' | 'keep' | 'replace' {
    if (!health) {
        return 'start';
    }
    return !health.attached || health.build === build || isSettled
        ? 'keep'
        : 'replace';
}

export class Keeper {
    private readonly build = currentBuild();
    private problem = '';
    private isSettled = false;

    constructor(
        private readonly worker: Worker,
        private readonly database: string | undefined
    ) {}

    private spawn(): string {
        const log = fileFor('worker.log');
        fs.mkdirSync(path.dirname(log), { recursive: true });
        const out = fs.openSync(log, 'w', 0o600);
        const child = spawn(
            process.execPath,
            [...process.execArgv, ...process.argv.slice(1, 2), 'worker'],
            {
                detached: true,
                windowsHide: true,
                stdio: ['ignore', out, out],
                env: {
                    ...process.env,
                    ...this.database && {
                        {{ENV_PREFIX}}_DATABASE_URL: this.database
                    },
                    [PORT_ENV]: String(this.worker.port),
                    [ATTACHED_ENV]: '1'
                }
            }
        );
        child.once('error', err => {
            console.error('[worker] could not start', err);
        });
        child.unref();
        fs.closeSync(out);
        return log;
    }

    private async until(isUp: boolean): Promise<boolean> {
        const limit = Date.now() + START_TIMEOUT;
        while (Date.now() < limit) {
            if (!!await this.worker.look() === isUp) {
                return true;
            }
            await wait(200);
        }
        return false;
    }

    async ensure(): Promise<void> {
        const health = await this.worker.look();
        const what = verdict(health, this.build, this.isSettled);
        if (what === 'keep') {
            this.isSettled = true;
            return;
        }
        if (what === 'replace') {
            await this.worker.quit();
            await this.until(false);
        }
        const log = this.spawn();
        if (!await this.until(true)) {
            throw new Error(`The worker did not start. See ${log}`);
        }
    }

    async watch(): Promise<void> {
        for (;;) {
            try {
                await this.ensure();
                this.problem = '';
            } catch (err) {
                const { message } = err as Error;
                if (message !== this.problem) {
                    console.error(`[worker] ${message}`);
                }
                this.problem = message;
            }
            await wait(CHECK_EVERY);
        }
    }
}
