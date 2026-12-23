import type { Request, Response, NextFunction } from 'express';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import { logCall } from '#core/request-log.js';

export default function requestLogger(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const { ip, method } = req;
    const url = redactUrl(req.originalUrl);
    const started = Date.now();

    const userId = req.user?.id;
    let idsMsg = '';
    if (userId) {
        idsMsg = ` u=${userId}`;
    }

    if (process.env.DEBUG) {
        logger.debug(`[${ip}] {${method}} Receiving ${url}${idsMsg}`);
    }

    res.on('close', () => {
        const usr = req.user?.id;
        if (usr && !idsMsg) {
            idsMsg = ` u=${usr}`;
        }

        logCall({
            call: `{req} [${ip}] ${method} ${url}${idsMsg}`,
            started,
            status: res.writableFinished ? res.statusCode : undefined
        });
    });

    next();
}
