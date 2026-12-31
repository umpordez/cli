import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import logger from '#core/logger.js';

const AGAIN = 5000;

export interface App {
    name: string;
    args: string[];
    blocked(): Promise<string>;
}

const nodeArgs = (args: string[]): string[] =>
    [...process.execArgv, ...process.argv.slice(1, 2), ...args];

export class Launcher {
    private readonly running = new Set<ChildProcess>();
    private readonly over = new AbortController();

    constructor(private readonly env: NodeJS.ProcessEnv) {}

    async launch(main: string[], others: App[]): Promise<number> {
        this.listenToSignals();
        const kept = others.map(app => this.keepUp(app));
        const code = await this.run(main);
        const wasAsked = this.isOver;
        this.stop();
        await Promise.all(kept);
        return wasAsked ? 0 : code;
    }

    private get isOver(): boolean {
        return this.over.signal.aborted;
    }

    private listenToSignals(): void {
        process.on('SIGTERM', () => this.stop());
        process.on('SIGHUP', () => this.stop());
        process.on('SIGINT', () => {
            if (process.stdin.isTTY) {
                this.over.abort();
            } else {
                this.stop();
            }
        });
    }

    private async run(args: string[]): Promise<number> {
        const child = spawn(process.execPath, nodeArgs(args), {
            stdio: ['ignore', 'inherit', 'inherit'],
            windowsHide: true,
            env: { ...process.env, ...this.env }
        });
        this.running.add(child);
        try {
            const [code] = await once(child, 'exit') as [number | null];
            return code ?? 1;
        } catch (err) {
            logger.error(`{${args[0]}} could not start`, err);
            return 1;
        } finally {
            this.running.delete(child);
        }
    }

    private async keepUp({ name, args, blocked }: App): Promise<void> {
        let said = '';
        while (!this.isOver) {
            const why = await blocked().catch((err: Error) => err.message);
            if (this.isOver) {
                return;
            }
            if (why) {
                if (why !== said) {
                    logger.info(`{${name}} ${why}`);
                }
            } else {
                await this.run(args);
                if (this.isOver) {
                    return;
                }
                logger.error(`{${name}} it ended. Starting it again`);
            }
            said = why;
            await this.pause();
        }
    }

    private async pause(): Promise<void> {
        try {
            await wait(AGAIN, undefined, { signal: this.over.signal });
        } catch (err) {
            if (!this.isOver) {
                throw err;
            }
        }
    }

    private stop(): void {
        this.over.abort();
        for (const child of this.running) {
            child.kill('SIGTERM');
        }
    }
}
