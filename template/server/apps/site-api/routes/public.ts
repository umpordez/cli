import type { Express, Request, Response } from 'express';
import express from 'express';
import { buildHandler } from '#apps-shared/utils.js';

const router = express.Router();

async function checkHealth(req: Request, res: Response): Promise<void> {
    await req.context.pingDatabase();
    res.json({ ok: true, message: 'Site API is running' });
}

router.get('/health', buildHandler(checkHealth));

export default function makeEndpoint(app: Express): void {
    app.use('/site', router);
}
