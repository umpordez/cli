import type { Knex } from 'knex';
import { z } from 'zod';
import type { WorkerState } from '../../shared/worker.js';
import { HttpError } from '../errors.js';
import { WorkerRunModel } from '../models/worker-runs.js';
import { PORT_ENV } from './env.js';
import { databaseId } from './lock.js';

/** What `/health` says, so nobody takes another program for it. */
export const NAME = '{{PROJECT_SLUG}}-worker';

const health = z.object({
    app: z.literal(NAME),
    build: z.string(),
    /** See databaseId(): a run has to go to the same data. */
    database: z.string(),
    /** Started by the site, which can also replace it. */
    attached: z.boolean()
});

/** Who answers on the port. */
export type Health = z.infer<typeof health>;

/** What only the process knows; the rest is in the database. */
export type Report = Pick<WorkerState, 'running' | 'next' | 'run'>;

const TIMEOUT = 10_000;

/** How the site and the commands talk to the worker. */
export class Worker {
    private readonly url: string;
    private database?: Promise<string>;

    constructor(readonly port: number, private readonly db: Knex) {
        this.url = `http://127.0.0.1:${port}`;
    }

    private async call<T>(method: 'GET' | 'POST', path: string): Promise<T> {
        const response = await fetch(this.url + path, {
            method, signal: AbortSignal.timeout(TIMEOUT)
        });
        if (!response.ok) {
            throw new HttpError(
                'internal', 502, `The worker answered ${response.status}`
            );
        }
        return await response.json() as T;
    }

    /** null when nobody answers. Throws when it is not our worker. */
    async look(): Promise<Health | null> {
        let answer: unknown;
        try {
            answer = await this.call('GET', '/health');
        } catch (err) {
            // What fetch throws when no answer came: nobody is there, or
            // it left in the middle of this.
            if (err instanceof TypeError) {
                return null;
            }
            throw this.taken('another program', err);
        }
        const { success, data } = health.safeParse(answer);
        if (!success) {
            throw this.taken('another program');
        }
        this.database ??= databaseId(this.db);
        if (data.database !== await this.database) {
            throw this.taken('the worker of another database');
        }
        return data;
    }

    private taken(by: string, cause?: unknown): HttpError {
        return Object.assign(new HttpError(
            'internal', 503, `Port ${this.port} is taken by ${by}. `
                + `Set ${PORT_ENV} to a free one.`
        ), { cause });
    }

    /** For a page or a command to show: off is an answer, not an error. */
    async state(): Promise<WorkerState> {
        let problem = '';
        try {
            if (await this.look()) {
                const { running, next, run } =
                    await this.call<Report>('GET', '/state');
                return { up: true, problem, running, next, run };
            }
        } catch (err) {
            problem = (err as Error).message;
        }
        return {
            up: false,
            problem,
            running: false,
            next: null,
            run: await new WorkerRunModel(this.db).last()
        };
    }

    /** Starts in the background: the run is followed in state(). */
    async run(): Promise<void> {
        if (!await this.look()) {
            throw new HttpError('internal', 503, 'The worker is not running');
        }
        await this.call('POST', '/run');
    }

    /** Only one that the site started. It ends its run first. */
    async quit(): Promise<void> {
        await this.call('POST', '/quit');
    }
}
