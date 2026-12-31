import http from 'node:http';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { handleError, listen, makeApp, notFound } from '#apps-shared/http.js';
import logger from '#core/logger.js';
import { logOutgoing } from '#core/outgoing-log.js';
import { WorkerRunModel } from '#core/models/worker-runs.js';
import { NAME, type Health, type Report } from './client.js';
import { PORT_ENV } from './env.js';
import { databaseId, takePlace } from './lock.js';
import { Runner } from './runner.js';

export function makeWorker(db: Knex, { runner }: { runner: Runner }): Express {
    const app = makeApp('worker');
    const runs = new WorkerRunModel(db);
    let database: Promise<string> | undefined;

    app.get('/health', async (_req, res) => {
        database ??= databaseId(db);
        const health: Health = {
            app: NAME, database: await database
        };
        res.json({ ok: true, ...health });
    });

    app.get('/state', async (_req, res) => {
        const report: Report = {
            running: runner.running,
            next: runner.next?.toISOString() ?? null,
            run: await runs.last()
        };
        res.json({ ok: true, ...report });
    });

    app.post('/run', (_req, res) => {
        runner.run().catch(err => {
            logger.error('{worker} the run was not saved', err);
        });
        res.status(202).json({ ok: true });
    });

    app.use(notFound);
    app.use(handleError('worker'));
    return app;
}

class Exit {
    private isLeaving = false;

    constructor(
        private readonly server: http.Server,
        private readonly runner: Runner
    ) {}

    async leave(): Promise<void> {
        if (this.isLeaving) {
            process.exit(1);
        }
        this.isLeaving = true;
        this.server.close();
        await this.runner.close();
        process.exit(0);
    }
}

export async function startWorker({ db, url, port }: {
    db: Knex;
    url: string | undefined;
    port: number;
}): Promise<void> {
    const place = await takePlace(url, err => {
        logger.error('{worker} lost the database', err);
        process.exit(1);
    });
    if (!place) {
        throw new Error('There is already a worker for this database. '
            + `If it is on another port, set ${PORT_ENV} to it.`);
    }

    logOutgoing();
    const runner = new Runner(db);
    const server = http.createServer(makeWorker(db, { runner }));
    const exit = new Exit(server, runner);
    process.on('SIGINT', () => void exit.leave());
    process.on('SIGTERM', () => void exit.leave());

    try {
        await listen(server, port);
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
            throw err;
        }
        throw new Error(`Port ${port} is in use: the worker needs it. `
            + `Set ${PORT_ENV} to a free one.`, { cause: err });
    }

    runner.watch();
}
