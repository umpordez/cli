import type { Knex } from 'knex';
import type { Run, RunResult } from '../../shared/worker.js';
import { WorkerRunModel } from '../models/worker-runs.js';
import { EVERY, runTask } from './task.js';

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

    get next(): Date | null {
        return this.nextAt === null ? null : new Date(this.nextAt);
    }

    run(): Promise<Run> {
        this.current ??= this.once().finally(() => {
            this.current = null;
        });
        return this.current;
    }

    private async once(): Promise<Run> {
        const started = new Date();
        let result: RunResult | null = null;
        let error = '';
        try {
            result = await this.task(this.db);
            console.log(`${new Date().toISOString()} [worker] the task ran: `
                + JSON.stringify(result));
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

    async close(): Promise<void> {
        this.isClosed = true;
        if (this.timer) {
            clearTimeout(this.timer);
        }
        await Promise.allSettled([this.current]);
    }
}
