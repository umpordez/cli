import http from 'node:http';
import path from 'node:path';
import express, { type Express } from 'express';
import type { Knex } from 'knex';
import { PIECES } from '#apps/pieces.js';
import { handleError, listen, makeApp, notFound } from '#apps-shared/http.js';
import { APP } from '#core/config.js';
import { logOutgoing } from '#core/outgoing-log.js';
import { VERSION } from '#core/package.js';
import dirname from '#core/dirname.js';
import { itemRoutes } from './routes/items.js';

export function makeApi(db: Knex): Express {
    const app = makeApp('api');

    app.get('/api/health', (_req, res) => {
        res.json({ ok: true, app: APP, version: VERSION });
    });
    app.use('/api/items', itemRoutes(db));
    for (const piece of PIECES) {
        if (piece.routes) {
            app.use(`/api/${piece.name}`, piece.routes(db));
        }
    }

    app.use('/api', notFound);
    app.use('/api', handleError('api'));
    return app;
}

export async function startServer({ db, port, dev = false }: {
    db: Knex;
    port: number;
    dev?: boolean;
}): Promise<{ port: number; server: http.Server }> {
    logOutgoing();
    const app = makeApi(db);
    const server = http.createServer(app);

    if (dev) {
        const { createServer } = await import('vite');
        const vite = await createServer({
            configFile: path.join(dirname, 'web/vite.config.ts'),
            server: { middlewareMode: true, ws: { server } }
        });
        app.use(vite.middlewares);
    } else {
        const root = path.join(dirname, 'dist/web');
        app.use(express.static(root));
        app.get('/{*path}', (_req, res) => {
            res.sendFile('index.html', { root });
        });
    }
    return { server, port: await listen(server, port) };
}
