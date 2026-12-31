import type { RequestHandler } from 'express';
import { redactUrl } from '#core/redact.js';
import { logRequest } from '#core/request-log.js';

const HEALTH = ['/api/health', '/health'];
const PAGE_ASSETS = ['script', 'style', 'image', 'font', 'manifest'];

export function requestLogger(app: string): RequestHandler {
    return (req, res, next) => {
        const { method, originalUrl } = req;
        const call = `{${app}} ${method} ${redactUrl(originalUrl)}`;
        const isRoutine = method === 'GET' && (
            HEALTH.includes(req.path)
            || PAGE_ASSETS.includes(req.get('Sec-Fetch-Dest') ?? '')
        );

        logRequest(res, { nameCall: () => call, isRoutine }, () => next());
    };
}
