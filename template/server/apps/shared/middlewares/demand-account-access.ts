import type { Request, Response, NextFunction } from 'express';
import { UnauthorizedError, ValidationError } from '#core/errors.js';
import { uuidField } from '../schemas.js';

export default async function demandAccountAccess(
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> {
    if (!req.user) {
        throw new UnauthorizedError();
    }

    const id = uuidField.safeParse(
        req.params.accountId ?? req.query.accountId
    );
    if (!id.success) {
        throw new ValidationError('accountIdRequired');
    }
    const accountId = id.data;

    req.accountRole = await req.context.user.demandAccount(
        req.user, accountId
    );
    req.accountId = accountId;
    next();
}
