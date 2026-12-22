import type { Knex } from 'knex';
import type { Run } from '../../shared/worker.js';

// The history is to look at, not to keep.
const KEEP = 100;

/** Everything that touches the `worker_runs` table. */
export class WorkerRunModel {
    constructor(private readonly db: Knex) {}

    async add(run: Omit<Run, 'id'>): Promise<Run> {
        const [saved] = await this.db<Run>('worker_runs')
            .insert(run).returning('*');
        await this.db.raw(`
            DELETE FROM worker_runs
            WHERE id NOT IN (
                SELECT id FROM worker_runs
                ORDER BY utc_started_on DESC
                LIMIT ?
            )
        `, [KEEP]);
        return saved;
    }

    /** The last one that ended. */
    async last(): Promise<Run | null> {
        const run = await this.db<Run>('worker_runs')
            .orderBy('utc_started_on', 'desc').first();
        return run ?? null;
    }
}
