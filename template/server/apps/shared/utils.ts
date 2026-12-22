import type { Request, Response, NextFunction } from 'express';

type AsyncHandler = (req: Request, res: Response) => Promise<void>;

export function buildHandler(handler: AsyncHandler) {
    return (req: Request, res: Response, next: NextFunction) => {
        handler(req, res).catch(next);
    };
}
