import type { Express } from 'express';
import { loadConfig } from '#core/config.js';
import { buildApp, type AppOptions } from '#shared/http.js';
import makeRoutes from './routes/index.js';

/** The public API, not listening yet: app.ts serves it, tests call it. */
export default function createApp(options: AppOptions = {}): Express {
    return buildApp({
        ...options,
        origins: loadConfig().siteCorsOrigins,
        routes: makeRoutes
    });
}
