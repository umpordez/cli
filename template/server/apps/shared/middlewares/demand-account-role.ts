import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError } from '#core/errors.js';

/**
 * Goes after demandAccountAccess: only these roles of the account get
 * through. Platform admins always do.
 *
 *   router.post('/members', demandAccountRole('owner', 'manager'), …)
 */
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
