import http from 'node:http';
import path from 'node:path';
import express, { type Express } from 'express';
import type { Knex } from 'knex';
import { EXTRAS } from './extras.js';
import { handleError, listen, makeApp, notFound } from './http.js';
import { ROOT, VERSION } from './root.js';
import { itemRoutes } from './routes/items.js';

/** What `/api/health` says, so `doctor` knows who has the port. */
export const APP = '{{PROJECT_SLUG}}';

/** The API, without the web app. */
export function makeApi(db: Knex): Express {
    const app = makeApp();

    app.get('/api/health', (_req, res) => {
        res.json({ ok: true, app: APP, version: VERSION });
    });
    app.use('/api/items', itemRoutes(db));
    for (const extra of EXTRAS) {
        app.use(`/api/${extra.name}`, extra.routes(db));
    }

    app.use('/api', notFound);
    app.use('/api', handleError('api'));
    return app;
}

export async function startServer({ db, port, dev = false }: {
    db: Knex;
    port: number;
    /** Serves web/ through Vite, with hot reload. */
    dev?: boolean;
}): Promise<{ port: number; server: http.Server }> {
    const app = makeApi(db);
    const server = http.createServer(app);

    if (dev) {
        const { createServer } = await import('vite');
        const vite = await createServer({
            configFile: path.join(ROOT, 'web/vite.config.ts'),
            server: { middlewareMode: true, ws: { server } }
        });
        app.use(vite.middlewares);
    } else {
        const root = path.join(ROOT, 'dist/web');
        app.use(express.static(root));
        app.get('/{*path}', (_req, res) => {
            res.sendFile('index.html', { root });
        });
    }
    return { server, port: await listen(server, port) };
}
