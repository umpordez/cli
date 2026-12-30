import type { Request, Response, NextFunction } from 'express';
import { McpAuth } from '../mcp-auth.js';
import { bearerOf } from '../runtime/token.js';

export default async function trySetMcpUser(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    const caller = await req.context.mcpToken.callerOf(
        bearerOf(req.headers.authorization)
    );
    if (caller) {
        req.user = caller.user;
        Object.assign(req, { auth: new McpAuth(caller, req.context.locale) });
    }
    next();
}
