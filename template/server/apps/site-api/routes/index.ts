import type { Express } from 'express';
import { publicWriteLimit } from '#shared/middlewares/rate-limit.js';
import makePublicRoute from './public.js';

export default function makeRoutes(app: Express): void {
    app.use(publicWriteLimit);

    makePublicRoute(app);
}
