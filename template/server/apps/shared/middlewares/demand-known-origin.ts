import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError } from '#core/errors.js';

const READS = ['GET', 'HEAD', 'OPTIONS'];

export default function demandKnownOrigin(origins: string[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const { origin } = req.headers;
        if (origin && !READS.includes(req.method)
            && !origins.includes(origin)) {
            throw new ForbiddenError('originNotAllowed');
        }
        next();
    };
}
