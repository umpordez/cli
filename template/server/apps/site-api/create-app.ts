import type { Express } from 'express';
import { loadConfig } from '#core/config.js';
import { buildApp, type AppOptions } from '#apps-shared/http.js';
import makeRoutes from './routes/index.js';

export default function createApp(options: AppOptions = {}): Express {
    return buildApp({
        ...options,
        origins: loadConfig().siteCorsOrigins,
        routes: makeRoutes
    });
}
