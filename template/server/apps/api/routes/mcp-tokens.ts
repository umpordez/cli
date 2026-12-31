import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#apps-shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#apps-shared/middlewares/demand-user.js';
import { userLimiter } from '#apps-shared/middlewares/rate-limit.js';
import { nameField, uuidParam } from '#apps-shared/schemas.js';
import { buildHandler, signedIn } from '#apps-shared/utils.js';
import { MCP_TOKEN_DAYS } from '#core/models/mcp-token.js';

const router = express.Router();
const HOUR = 60 * 60 * 1000;
const createLimit = userLimiter(20, HOUR);

const createSchema = z.object({
    name: nameField,
    days: z.literal(MCP_TOKEN_DAYS),
    can_write: z.boolean().default(false)
});

async function handleList(req: Request, res: Response): Promise<void> {
    const tokens = await req.context.mcpToken.list(signedIn(req).id);
    res.json({ ok: true, tokens });
}

async function handleCreate(req: Request, res: Response): Promise<void> {
    const { name, days, can_write: canWrite } = createSchema.parse(req.body);
    const made = await req.context.mcpToken.create(
        signedIn(req).id, { name, days, canWrite }
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ...made });
}

async function handleRevoke(req: Request, res: Response): Promise<void> {
    await req.context.mcpToken.revoke(
        signedIn(req).id, uuidParam(req, 'id')
    );
    res.json({ ok: true });
}

router.get('/mcp-tokens', buildHandler(handleList));
router.post('/mcp-tokens', createLimit, buildHandler(handleCreate));
router.delete('/mcp-tokens/:id', buildHandler(handleRevoke));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/user',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        router
    );
}
