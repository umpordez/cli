import type { Request, Response, NextFunction } from 'express';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import { RequestCall } from '#core/request-log.js';

class ApiCall extends RequestCall {
    constructor(private readonly req: Request, res: Response) {
        const { ip, method, originalUrl } = req;
        super(res, `{req} [${ip}] ${method} ${redactUrl(originalUrl)}`);
    }

    protected override describe(): string {
        const userId = this.req.user?.id;
        return super.describe() + (userId ? ` u=${userId}` : '');
    }
}

export default function requestLogger(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    new ApiCall(req, res).run(() => {
        logger.debug(`{req} receiving ${redactUrl(req.originalUrl)}`);
        next();
    });
}
