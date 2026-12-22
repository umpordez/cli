import type { Express, Request, Response } from 'express';
import express from 'express';
import { buildHandler } from '#shared/utils.js';

const router = express.Router();

// For uptime monitors and load balancers: 503 when the database
// doesn't answer. Not `/health`, which is the app's health data.
async function handleStatus(req: Request, res: Response): Promise<void> {
    await req.context.pingDatabase();
    res.json({ ok: true });
}

router.get('/status', buildHandler(handleStatus));

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
