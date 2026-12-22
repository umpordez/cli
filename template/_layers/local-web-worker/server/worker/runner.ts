import type { Knex } from 'knex';
import type { Run, RunResult } from '../../shared/worker.js';
import { WorkerRunModel } from '../models/worker-runs.js';
import { EVERY, runTask } from './task.js';

/** Runs the task, now and every so often, never twice at once. */
export class Runner {
    private readonly runs: WorkerRunModel;
    private current: Promise<Run> | null = null;
    private timer: NodeJS.Timeout | null = null;
    private nextAt: number | null = null;
    private isClosed = false;

    constructor(
        private readonly db: Knex,
        private readonly task = runTask
    ) {
        this.runs = new WorkerRunModel(db);
    }

    get running(): boolean {
        return !!this.current;
    }

    /** When the next one starts by itself. */
    get next(): Date | null {
        return this.nextAt === null ? null : new Date(this.nextAt);
    }

    /** Starts one, or joins the one that is going. */
    run(): Promise<Run> {
        this.current ??= this.once().finally(() => {
            this.current = null;
        });
        return this.current;
    }

    /** A task that fails is a run too, with what went wrong. */
    private async once(): Promise<Run> {
        const started = new Date();
        let result: RunResult | null = null;
        let error = '';
        try {
            result = await this.task(this.db);
        } catch (err) {
            console.error('[worker] the task failed', err);
            error = (err as Error).message;
        }
        return this.runs.add({
            utc_started_on: started.toISOString(),
            utc_ended_on: new Date().toISOString(),
            result,
            error
        });
    }

    /** One now, and the next one `EVERY` after each ends. */
    watch(): void {
        const turn = async (): Promise<void> => {
            this.nextAt = null;
            try {
                await this.run();
            } catch (err) {
                console.error('[worker] the run was not saved', err);
            }
            if (!this.isClosed) {
                this.nextAt = Date.now() + EVERY;
                this.timer = setTimeout(() => void turn(), EVERY);
            }
        };
        void turn();
    }

    /** No more runs: it waits for the one that is going. */
    async close(): Promise<void> {
        this.isClosed = true;
        if (this.timer) {
            clearTimeout(this.timer);
        }
        // Whoever started it hears when it fails.
        await Promise.allSettled([this.current]);
    }
}
