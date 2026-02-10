import type { Request, Response, NextFunction } from 'express';

export default async function trySetUserByToken(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const token = req.cookies?.auth_token;

        if (!token) {
            next();
            return;
        }

        const user = await req.context.auth.getUserByToken(token);

        if (user) {
            req.user = user;
        }
    } catch {
        // Token invalid or expired — continue without user
    }

    next();
}
