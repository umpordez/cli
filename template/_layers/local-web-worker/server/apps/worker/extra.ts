import type { Knex } from 'knex';
import type { Run } from '#contract/worker.js';
import type { Check } from '#root/console/checks.js';
import { statusLine } from '#root/console/status.js';
import { ago, count } from '#root/console/format.js';
import type { Extra } from '#root/extra.js';
import { WorkerRunModel } from '#core/models/worker-runs.js';
import { startWorker } from './app.js';
import { Worker } from './client.js';
import { PORT_ENV, workerEnv } from './env.js';
import { workerRoutes } from './routes.js';

const { port } = workerEnv;

export function runText(run: Run | null): string {
    if (!run) {
        return 'has not run yet';
    }
    return run.result
        ? `ran ${ago(run.utc_ended_on)}: `
            + `${count(run.result.overdue, 'item')} overdue`
        : `failed ${ago(run.utc_ended_on)}: ${run.error}`;
}

async function findLastRun(db: Knex): Promise<Run | null> {
    try {
        return await new WorkerRunModel(db).last();
    } catch (err) {
        if ((err as { code?: string }).code !== '42P01') {
            throw err;
        }
        return null;
    }
}

async function check(db: Knex | null): Promise<Check> {
    const name = 'Worker';
    if (!db) {
        return { name, state: 'off', text: 'not looked at, with no database' };
    }
    let isUp: boolean;
    try {
        isUp = !!await new Worker(port, db).look();
    } catch (err) {
        return { name, state: 'warn', text: (err as Error).message };
    }
    const run = await findLastRun(db);
    const text = `${isUp ? `up on port ${port}` : 'off'}, ${runText(run)}`;
    if (run?.error) {
        return {
            name, state: 'warn', text,
            fix: 'The whole error is in the terminal where it runs'
        };
    }
    return isUp
        ? { name, state: 'ok', text }
        : { name, state: 'off', text, fix: 'It starts with {{PROJECT_SLUG}}' };
}

export const worker: Extra = {
    name: 'worker',
    about: `what runs on its own, port {{WORKER_PORT}} or ${PORT_ENV}`,

    async run({ db, url }) {
        await startWorker({ db, url, port });
        console.log(`worker on port ${port}`);
    },

    routes: db => workerRoutes(new Worker(port, db)),

    async blocked({ db }) {
        return await new Worker(port, db).look()
            ? `already up on port ${port}, on its own. `
                + 'What it does shows where it runs'
            : '';
    },

    async status(db) {
        const state = await new Worker(port, db).state();
        const text = state.problem
            || `${state.up ? 'up' : 'off'}, ${runText(state.run)}`;
        return {
            json: { worker: state },
            lines: [statusLine('Worker', text)]
        };
    },

    check
};
