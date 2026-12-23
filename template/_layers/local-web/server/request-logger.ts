import type { RequestHandler } from 'express';
import { env } from './env.js';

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

        res.on('close', () => {
            const { statusCode: status, writableFinished } = res;
            const line = `${new Date().toISOString()} [${app}] `
                + `${method} ${originalUrl} : `
                + `${writableFinished ? `http=${status}` : 'closed'} `
                + `${Date.now() - started}ms`;
            if (status >= 500) {
                console.error(line);
            } else if (status >= 400) {
                console.warn(line);
            } else if (env.debug || !isRoutine || !writableFinished) {
                console.log(line);
            }
        });
        next();
    };
}
