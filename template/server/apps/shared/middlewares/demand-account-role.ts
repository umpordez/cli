import type { Request, Response, NextFunction } from 'express';
import { demandRole } from '#core/roles.js';
import type { AccountRole } from '#shared/role.js';

export default function demandAccountRole(...roles: AccountRole[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        demandRole(req.accountRole, ...roles);
        next();
    };
}
