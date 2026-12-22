import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#shared/middlewares/demand-user.js';
import { buildHandler } from '#shared/utils.js';
import logger from '#core/logger.js';

const router = express.Router();

const eventSchema = z.object({
    kind: z.string().min(1).max(64),
    occurredAt: z.iso.datetime(),
    durationMs: z.number().int().nonnegative().optional(),
    payload: z.record(z.string(), z.unknown()).optional()
});

const syncSchema = z.object({
    events: z.array(eventSchema).max(500)
});

async function handleSync(
    req: Request,
    res: Response
): Promise<void> {
    const { events } = syncSchema.parse(req.body);

    logger.info(
        `{health} received ${events.length} events `
        + `from user_id=${req.user!.id}`
    );

    res.json({ ok: true, accepted: events.length });
}

router.post(
    '/health/sync',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    buildHandler(handleSync)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
