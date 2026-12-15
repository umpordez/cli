import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError, UnauthorizedError } from '#core/errors.js';

export default function demandAdminUser(
    req: Request,
    _res: Response,
    next: NextFunction
): void {
    if (!req.user) {
        throw new UnauthorizedError();
    }
    if (req.user.role !== 'admin') {
        throw new ForbiddenError('adminRequired');
    }
    next();
}
