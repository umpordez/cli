import type { Express } from 'express';
import { buildApp, type AppOptions } from '#apps-shared/http.js';
import makeRoutes from './routes/index.js';

export default function createApp(options: AppOptions = {}): Express {
    return buildApp({ ...options, origins: [], routes: makeRoutes });
}
