import type { Knex } from 'knex';
import { z } from 'zod';
import type { WorkerState } from '../../shared/worker.js';
import { HttpError } from '../errors.js';
import { WorkerRunModel } from '../models/worker-runs.js';
import { PORT_ENV } from './env.js';
import { databaseId } from './lock.js';

export const NAME = '{{PROJECT_SLUG}}-worker';

const health = z.object({
    app: z.literal(NAME),
    build: z.string(),
    database: z.string(),
    attached: z.boolean()
});

export type Health = z.infer<typeof health>;

export type Report = Pick<WorkerState, 'running' | 'next' | 'run'>;

const TIMEOUT = 10_000;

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

    async look(): Promise<Health | null> {
        let answer: unknown;
        try {
            answer = await this.call('GET', '/health');
        } catch (err) {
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

    async run(): Promise<void> {
        if (!await this.look()) {
            throw new HttpError('internal', 503, 'The worker is not running');
        }
        await this.call('POST', '/run');
    }

    async quit(): Promise<void> {
        await this.call('POST', '/quit');
    }
}
