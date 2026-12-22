import type { Knex } from 'knex';
import type { Run } from '../../shared/worker.js';
import { fileFor } from '../config.js';
import type { Check } from '../console/checks.js';
import { statusLine } from '../console/status.js';
import { ago, count } from '../console/terminal.js';
import type { Extra } from '../extra.js';
import { WorkerRunModel } from '../models/worker-runs.js';
import { startWorker } from './app.js';
import { Worker } from './client.js';
import { PORT_ENV, workerEnv } from './env.js';
import { ATTACHED_ENV, Keeper } from './keeper.js';
import { workerRoutes } from './routes.js';

// What the command, the site, `status` and `doctor` get from the
// worker. The terminal speaks English: see "Rules" in AGENTS.md.

const { port } = workerEnv;

/** "ran 5 minutes ago: 2 items overdue" */
export function runText(run: Run | null): string {
    if (!run) {
        return 'has not run yet';
    }
    return run.result
        ? `ran ${ago(run.utc_ended_on)}: `
            + `${count(run.result.overdue, 'item')} overdue`
        : `failed ${ago(run.utc_ended_on)}: ${run.error}`;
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
    let run: Run | null;
    try {
        run = await new WorkerRunModel(db).last();
    } catch (err) {
        // 42P01: its table comes with the next start, as "Tables" says.
        if ((err as { code?: string }).code !== '42P01') {
            throw err;
        }
        run = null;
    }
    const text = `${isUp ? `up on port ${port}` : 'off'}, ${runText(run)}`;
    if (run?.error) {
        return {
            name, state: 'warn', text,
            fix: `The whole error is in ${fileFor('worker.log')}, or in `
                + 'the terminal of "{{PROJECT_SLUG}} worker"'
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
        await startWorker({
            db, url, port, attached: !!process.env[ATTACHED_ENV]
        });
        console.log(`worker on port ${port}`);
    },

    routes: db => workerRoutes(new Worker(port, db)),

    async start({ db, url }) {
        const client = new Worker(port, db);
        void new Keeper(client, url).watch();

        const leave = async (): Promise<void> => {
            try {
                // One started by hand or by systemd is not ours to stop.
                if ((await client.look())?.attached) {
                    await client.quit();
                }
            } catch (err) {
                console.error('[worker] it was left running', err);
            }
            process.exit(0);
        };
        for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
            process.once(signal, leave);
        }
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
