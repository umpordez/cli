import type { Request, Response, NextFunction } from 'express';
import {
    ForbiddenError,
    UnauthorizedError,
    ValidationError
} from '#core/errors.js';

export default async function demandAccountAccess(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    if (!req.user) {
        throw new UnauthorizedError();
    }

    const accountId = req.params.accountId || req.query.accountId;
    if (typeof accountId !== 'string' || !accountId) {
        throw new ValidationError('accountIdRequired');
    }

    // Admins get role "admin" on every account.
    const userAccount = req.user.role === 'admin'
        ? { role: 'admin' }
        : await req.context.user.getAccount(
            req.user.id,
            accountId,
            req.user.role
        );
    if (!userAccount) {
        throw new ForbiddenError('accountForbidden');
    }

    req.accountId = accountId;
    req.accountRole = userAccount.role;
    next();
}
