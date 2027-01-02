import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import logger from '#core/logger.js';

const RESTART_AFTER = 5000;

export interface App {
    name: string;
    args: string[];
    blocked(): Promise<string>;
}

const nodeArgs = (args: string[]): string[] =>
    [...process.execArgv, ...process.argv.slice(1, 2), ...args];

export class Launcher {
    private readonly runningChildren = new Set<ChildProcess>();
    private readonly stopping = new AbortController();

    constructor(private readonly extraEnv: NodeJS.ProcessEnv) {}

    async launch(main: string[], others: App[]): Promise<number> {
        this.listenToSignals();
        const kept = others.map(app => this.keepRunning(app));
        const code = await this.runUntilExit(main);
        const wasAsked = this.isStopping;
        this.stopAll();
        await Promise.all(kept);
        return wasAsked ? 0 : code;
    }

    private get isStopping(): boolean {
        return this.stopping.signal.aborted;
    }

    private listenToSignals(): void {
        process.on('SIGTERM', () => this.stopAll());
        process.on('SIGHUP', () => this.stopAll());
        process.on('SIGINT', () => {
            if (process.stdin.isTTY) {
                this.stopping.abort();
            } else {
                this.stopAll();
            }
        });
    }

    private async runUntilExit(args: string[]): Promise<number> {
        const child = spawn(process.execPath, nodeArgs(args), {
            stdio: ['ignore', 'inherit', 'inherit'],
            windowsHide: true,
            env: { ...process.env, ...this.extraEnv }
        });
        this.runningChildren.add(child);
        try {
            const [code] = await once(child, 'exit') as [number | null];
            return code ?? 1;
        } catch (err) {
            logger.error(`{${args[0]}} could not start`, err);
            return 1;
        } finally {
            this.runningChildren.delete(child);
        }
    }

    private async keepRunning({ name, args, blocked }: App): Promise<void> {
        let said = '';
        while (!this.isStopping) {
            const why = await blocked().catch((err: Error) => err.message);
            if (this.isStopping) {
                return;
            }
            if (why && why !== said) {
                logger.info(`{${name}} ${why}`);
            }
            said = why;
            if (!why) {
                await this.runUntilExit(args);
                if (this.isStopping) {
                    return;
                }
                logger.error(`{${name}} it ended. Starting it again`);
            }
            await this.waitToRetry();
        }
    }

    private async waitToRetry(): Promise<void> {
        try {
            await wait(RESTART_AFTER, undefined, {
                signal: this.stopping.signal
            });
        } catch (err) {
            if (!this.isStopping) {
                throw err;
            }
        }
    }

    private stopAll(): void {
        this.stopping.abort();
        for (const child of this.runningChildren) {
            child.kill('SIGTERM');
        }
    }
}
