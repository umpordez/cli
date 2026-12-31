import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError, UnauthorizedError } from '#core/errors.js';
import type { Role } from '#shared/role.js';

type AsyncHandler = (req: Request, res: Response) => Promise<void>;

export function buildHandler(handler: AsyncHandler) {
    return (req: Request, res: Response, next: NextFunction) => {
        handler(req, res).catch(next);
    };
}

export function signedIn(
    req: Express.Request
): NonNullable<Express.Request['user']> {
    if (!req.user) {
        throw new UnauthorizedError();
    }
    return req.user;
}

export function accountOf(
    req: Express.Request
): { id: string; role: Role } {
    if (!req.accountId || !req.accountRole) {
        throw new ForbiddenError('accountForbidden');
    }
    return { id: req.accountId, role: req.accountRole };
}
