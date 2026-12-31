import type { Request, Response, NextFunction } from 'express';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import { logRequest } from '#core/request-log.js';

export default function requestLogger(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const { ip, method } = req;
    const url = redactUrl(req.originalUrl);

    function nameCall(): string {
        const userId = req.user?.id;
        return `{req} [${ip}] ${method} ${url}${userId ? ` u=${userId}` : ''}`;
    }

    logRequest(res, { nameCall }, () => {
        logger.debug(`[${ip}] {${method}} Receiving ${url}`);
        next();
    });
}
