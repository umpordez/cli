import type { Request, Response, NextFunction } from 'express';
import { demandRole, type AccountRole } from '#core/roles.js';

export default function demandAccountRole(...roles: AccountRole[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        demandRole(req.accountRole ?? '', ...roles);
        next();
    };
}
