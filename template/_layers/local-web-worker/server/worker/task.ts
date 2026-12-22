import type { Knex } from 'knex';
import type { RunResult } from '../../shared/worker.js';

// The example of something that runs on its own: it counts the items
// that are past their due date. Replace it with the work of this app,
// like reading a site, sending what is due or cleaning what is old.

/** From the end of a run to the start of the next. */
export const EVERY = 5 * 60 * 1000;

/** What it returns is saved with the run, and shown where runs are. */
export async function runTask(db: Knex): Promise<RunResult> {
    const { rows: [found] } = await db.raw<{ rows: RunResult[] }>(`
        SELECT count(*)::int AS overdue
        FROM items
        WHERE due_on < current_date AND status <> 'done'
    `);
    return found;
}
