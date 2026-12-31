import type { Request, Response, NextFunction } from 'express';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import { RequestLogger } from '#core/base-request-logger.js';

class ApiLogger extends RequestLogger {
    constructor(private readonly req: Request, res: Response) {
        const { ip, method, originalUrl } = req;
        super(res, `{req} [${ip}] ${method} ${redactUrl(originalUrl)}`);
    }

    protected override describeCall(): string {
        const userId = this.req.user?.id;
        return super.describeCall() + (userId ? ` u=${userId}` : '');
    }
}

export default function requestLogger(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    new ApiLogger(req, res).run(() => {
        logger.debug(`{req} receiving ${redactUrl(req.originalUrl)}`);
        next();
    });
}
