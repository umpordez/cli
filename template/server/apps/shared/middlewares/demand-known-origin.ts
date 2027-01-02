import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError } from '#core/errors.js';

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

export default function demandKnownOrigin(origins: string[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const { origin } = req.headers;
        if (origin && !READ_METHODS.includes(req.method)
            && !origins.includes(origin)) {
            throw new ForbiddenError('originNotAllowed');
        }
        next();
    };
}
