import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError } from '#core/errors.js';

export default function demandAccountRole(
    ...roles: ('owner' | 'manager' | 'user')[]
) {
    const allowed: string[] = ['admin', ...roles];
    return (req: Request, _res: Response, next: NextFunction): void => {
        if (!allowed.includes(req.accountRole ?? '')) {
            throw new ForbiddenError();
        }
        next();
    };
}
