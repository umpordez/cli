import type { Express, Request, Response } from 'express';
import express from 'express';
import Context from '#core/context.js';
import { AppError, ValidationError } from '#core/errors.js';
import logger from '#core/logger.js';
import { limiter, userLimiter } from '#shared/middlewares/rate-limit.js';
import { buildHandler } from '#shared/utils.js';
import {
    demandMcpToken,
    McpAuth,
    trySetMcpUser
} from '../middlewares/mcp-token.js';
import { partsFor } from '../registry.js';
import { makeHandler } from '../runtime/http.js';
import { callName } from '../runtime/request-log.js';
import { makeServer } from '../runtime/server.js';

const router = express.Router();
const MINUTE = 60 * 1000;
const MAX_BODY_BYTES = 100 * 1024;

const refusedLimit = limiter(30, MINUTE, { skip: req => !!req.user });
const callLimit = userLimiter(300, MINUTE);

const handle = makeHandler(({ authInfo }) => {
    if (!(authInfo instanceof McpAuth)) {
        throw new Error('an MCP call got here without its caller');
    }
    const { user, canWrite, locale } = authInfo;
    return makeServer(partsFor(
        async () => ({ user, context: new Context(locale) }), canWrite
    ));
}, { maxBodyBytes: MAX_BODY_BYTES, log: logger });

const isOneMessage = (body: unknown): body is object =>
    !!body && typeof body === 'object' && !Array.isArray(body);

async function handleMcp(req: Request, res: Response): Promise<void> {
    if (!isOneMessage(req.body)) {
        throw new ValidationError('bodyInvalid');
    }
    logger.info(`{mcp} ${callName(req.body)} u=${req.user?.id}`);
    await handle(req, res, req.body);
}

async function handleOtherMethod(_req: Request, res: Response): Promise<void> {
    res.setHeader('Allow', 'POST');
    throw new AppError('notFound', 405);
}

router.post(
    '/mcp',
    trySetMcpUser,
    refusedLimit,
    demandMcpToken,
    callLimit,
    buildHandler(handleMcp)
);
router.all('/mcp', buildHandler(handleOtherMethod));

export default function makeEndpoint(app: Express): void {
    app.use(router);
}
