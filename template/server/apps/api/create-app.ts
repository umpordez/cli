import type { Express } from 'express';
import { loadConfig } from '#core/config.js';
import { buildApp, type AppOptions } from '#shared/http.js';
import { HEALTH_SYNC_PATH } from './routes/health.js';
import makeRoutes from './routes/index.js';

export default function createApp(options: AppOptions = {}): Express {
    return buildApp({
        ...options,
        origins: loadConfig().corsOrigins,
        largeBodies: [HEALTH_SYNC_PATH],
        routes: makeRoutes
    });
}
