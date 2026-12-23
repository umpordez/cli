import type { Knex } from 'knex';
import type { RunResult } from '#contract/worker.js';
import { one } from '#core/db.js';

export const EVERY = 5 * 60 * 1000;

export async function runTask(db: Knex): Promise<RunResult> {
    const { rows } = await db.raw<{ rows: RunResult[] }>(`
        SELECT count(*)::int AS overdue
        FROM items
        WHERE due_on < current_date AND status <> 'done'
    `);
    return one(rows);
}
