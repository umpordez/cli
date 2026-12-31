import type { Request, Response, NextFunction } from 'express';
import logger from '#core/logger.js';

function tokenOf(req: Request): string | undefined {
    const { authorization } = req.headers;
    return authorization?.startsWith('Bearer ')
        ? authorization.slice('Bearer '.length).trim()
        : req.cookies?.auth_token;
}

export default async function trySetUserByToken(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const token = tokenOf(req);
        const user = token && await req.context.auth.getUserByToken(token);
        if (user) {
            req.user = user;
        }
    } catch (err) {
        logger.error('{auth} token middleware error', err);
    }

    next();
}
