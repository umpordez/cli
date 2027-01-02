import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import { MAX_LARGE_BODY_SIZE } from '#apps-shared/http.js';
import { buildHandler, signedIn } from '#apps-shared/utils.js';
import logger from '#core/logger.js';

export const HEALTH_SYNC_PATH = '/api/health/sync';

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

async function receiveEvents(
    req: Request,
    res: Response
): Promise<void> {
    const { events } = syncSchema.parse(req.body);

    logger.info(
        `{health} received ${events.length} events `
        + `from user_id=${signedIn(req).id}`
    );

    res.json({ ok: true, accepted: events.length });
}

router.post(
    '/health/sync',
    trySetUserByTokenMiddleware,
    demandUserMiddleware,
    express.json({ limit: MAX_LARGE_BODY_SIZE }),
    buildHandler(receiveEvents)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
