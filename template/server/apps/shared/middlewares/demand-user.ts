import type { Request, Response, NextFunction } from 'express';
import { UnauthorizedError } from '#core/errors.js';

export default function demandUser(
    req: Request,
    _res: Response,
    next: NextFunction
): void {
    if (!req.user) {
        throw new UnauthorizedError();
    }
    next();
}
