import type { Express } from 'express';
import { loadConfig } from '#core/config.js';
import { buildApp, type AppOptions } from '#apps-shared/http.js';
//: if sync
import { HEALTH_SYNC_PATH } from './routes/health.js';
//: end
import makeRoutes from './routes/index.js';

export default function createApp(options: AppOptions = {}): Express {
    return buildApp({
        ...options,
        origins: loadConfig().corsOrigins,
        //: if sync
        largeBodies: [HEALTH_SYNC_PATH],
        //: end
        routes: makeRoutes
    });
}
