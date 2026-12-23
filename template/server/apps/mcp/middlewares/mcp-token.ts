import type { Request, Response, NextFunction } from 'express';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { UnauthorizedError } from '#core/errors.js';
import type { User } from '#core/models/auth.js';
import type { McpCaller } from '#core/models/mcp-token.js';
import type { Locale } from '#root/i18n/index.js';

export class McpAuth implements AuthInfo {
    readonly token = '';
    readonly clientId: string;
    readonly scopes: string[];
    readonly user: User;
    readonly canWrite: boolean;

    constructor({ user, canWrite }: McpCaller, readonly locale: Locale) {
        this.user = user;
        this.canWrite = canWrite;
        this.clientId = user.id;
        this.scopes = canWrite ? ['read', 'write'] : ['read'];
    }
}

export async function trySetMcpUser(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    const [, token = ''] = /^Bearer +(\S+)$/i.exec(
        req.headers.authorization ?? ''
    ) ?? [];
    const caller = await req.context.mcpToken.callerOf(token);
    if (caller) {
        req.user = caller.user;
        Object.assign(req, { auth: new McpAuth(caller, req.context.locale) });
    }
    next();
}

export function demandMcpToken(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    if (!req.user) {
        res.setHeader('WWW-Authenticate', 'Bearer');
        throw new UnauthorizedError();
    }
    next();
}
