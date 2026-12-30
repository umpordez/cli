import type { Request, Response, NextFunction } from 'express';
import { UnauthorizedError } from '#core/errors.js';

export default function demandMcpToken(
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
