import { Router } from 'express';
import type { Worker } from './client.js';

/** Mounted on /api/worker: what the web app shows and asks. */
export function workerRoutes(worker: Worker): Router {
    const router = Router();

    router.get('/', async (_req, res) => {
        res.json({ ok: true, ...await worker.state() });
    });

    router.post('/run', async (_req, res) => {
        await worker.run();
        res.status(202).json({ ok: true });
    });

    return router;
}
