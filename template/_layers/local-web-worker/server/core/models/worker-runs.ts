import type { Knex } from 'knex';
import type { Run } from '#shared/worker.js';
import { one } from '#core/db.js';

const MAX_RUNS = 100;

export class WorkerRunModel {
    constructor(private readonly db: Knex) {}

    async add(run: Omit<Run, 'id'>): Promise<Run> {
        const saved = one(await this.db<Run>('worker_runs')
            .insert(run).returning('*'));
        await this.db.raw(`
            DELETE FROM worker_runs
            WHERE id NOT IN (
                SELECT id FROM worker_runs
                ORDER BY utc_started_on DESC
                LIMIT ?
            )
        `, [MAX_RUNS]);
        return saved;
    }

    async last(): Promise<Run | null> {
        const run = await this.db<Run>('worker_runs')
            .orderBy('utc_started_on', 'desc').first();
        return run ?? null;
    }
}
