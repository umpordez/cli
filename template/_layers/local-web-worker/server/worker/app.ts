import http from 'node:http';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { HttpError } from '../errors.js';
import { handleError, listen, makeApp, notFound } from '../http.js';
import { WorkerRunModel } from '../models/worker-runs.js';
import { currentBuild } from './build.js';
import { NAME, type Health, type Report } from './client.js';
import { PORT_ENV } from './env.js';
import { databaseId, takePlace } from './lock.js';
import { Runner } from './runner.js';

// Without the site asking for this long, it was closed.
const ALONE = 60_000;

/**
 * The worker, behind a small HTTP API that only the site and the
 * commands call: see client.ts. What a run finds goes to the database,
 * and whoever wants it reads it there.
 */
export function makeWorker(db: Knex, { runner, quit }: {
    runner: Runner;
    /** Only when the site started it: the others are not its to stop. */
    quit?: () => void;
}): Express {
    const app = makeApp();
    const runs = new WorkerRunModel(db);
    const build = currentBuild();
    let database: Promise<string> | undefined;

    app.get('/health', async (_req, res) => {
        database ??= databaseId(db);
        const health: Health = {
            app: NAME,
            build,
            database: await database,
            attached: !!quit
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

    // It answers before the run ends: follow it in /state.
    app.post('/run', (_req, res) => {
        runner.run().catch(err => {
            console.error('[worker] the run was not saved', err);
        });
        res.status(202).json({ ok: true });
    });

    app.post('/quit', (_req, res) => {
        if (!quit) {
            throw new HttpError('forbidden', 403);
        }
        res.json({ ok: true });
        quit();
    });

    app.use(notFound);
    app.use(handleError('worker'));
    return app;
}

/** `attached`: started by the site, it leaves when the site does. */
export async function startWorker({ db, url, port, attached }: {
    db: Knex;
    url: string | undefined;
    port: number;
    attached: boolean;
}): Promise<void> {
    const place = await takePlace(url, err => {
        console.error('[worker] lost the database', err);
        process.exit(1);
    });
    if (!place) {
        throw new Error('There is already a worker for this database. '
            + `If it is on another port, set ${PORT_ENV} to it.`);
    }

    const runner = new Runner(db);
    let isLeaving = false;
    const leave = async (): Promise<void> => {
        // Asked twice, it does not wait.
        if (isLeaving) {
            process.exit(1);
        }
        isLeaving = true;
        server.close();
        await runner.close();
        process.exit(0);
    };
    process.on('SIGINT', leave);
    process.on('SIGTERM', leave);

    const server = http.createServer(makeWorker(db, {
        runner, quit: attached ? () => void leave() : undefined
    }));
    let asked = Date.now();
    server.on('request', () => {
        asked = Date.now();
    });
    try {
        await listen(server, port);
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
            throw err;
        }
        throw new Error(`Port ${port} is in use: the worker needs it. `
            + `Set ${PORT_ENV} to a free one.`, { cause: err });
    }

    if (attached) {
        setInterval(() => {
            if (!runner.running && Date.now() - asked > ALONE) {
                void leave();
            }
        }, ALONE / 4);
    }
    runner.watch();
}
