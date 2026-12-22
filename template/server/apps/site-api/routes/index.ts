import type { Express } from 'express';
import { publicWriteLimit } from '#shared/middlewares/rate-limit.js';
import makePublicRoute from './public.js';

export default function makeRoutes(app: Express): void {
    // Nobody signs in here, so every write is limited by IP.
    app.use(publicWriteLimit);

    makePublicRoute(app);

    // Add new site API route modules here as the project grows:
    // makeCustomerRoute(app);
    // makeCheckoutRoute(app);
}
