import type { Request, Response, NextFunction } from 'express';
import logger from '#core/logger.js';

export default async function trySetUserByToken(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const rawAuth = req.headers.authorization;
        const auth = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
        let token: string | null = null;
        if (auth && auth.startsWith('Bearer ')) {
            token = auth.slice('Bearer '.length).trim();
        } else if (req.cookies?.auth_token) {
            token = req.cookies.auth_token;
        }

        if (!token) {
            next();
            return;
        }

        const user = await req.context.auth.getUserByToken(token);
        if (user) {
            req.user = user;
        }
    } catch (err) {
        logger.error('{auth} token middleware error', err);
    }

    next();
}
