import type { RequestHandler } from 'express';
import { redactUrl } from '#core/redact.js';
import { logCall } from '#core/request-log.js';

const HEALTH = ['/api/health', '/health'];
const PAGE_ASSETS = ['script', 'style', 'image', 'font', 'manifest'];

export function requestLogger(app: string): RequestHandler {
    return (req, res, next) => {
        const { method, originalUrl } = req;
        const started = Date.now();
        const isRoutine = method === 'GET' && (
            HEALTH.includes(req.path)
            || PAGE_ASSETS.includes(req.get('Sec-Fetch-Dest') ?? '')
        );

        res.on('close', () => logCall({
            call: `[${app}] ${method} ${redactUrl(originalUrl)}`,
            started,
            status: res.writableFinished ? res.statusCode : undefined,
            isRoutine
        }));
        next();
    };
}
