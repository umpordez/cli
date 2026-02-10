import type { Express } from 'express';
import makeAuthRoute from './auth.js';
import makeUserRoute from './user.js';
import makeAccountRoute from './account.js';
import makeAdminRoute from './admin.js';
import makeFilesRoute from './files.js';

export default function makeRoutes(app: Express): void {
    makeAuthRoute(app);
    makeUserRoute(app);
    makeAccountRoute(app);
    makeAdminRoute(app);
    makeFilesRoute(app);

    // Add new route modules here as the project grows:
    // makeCompanyRoute(app);
    // makeEmployeeRoute(app);
    // makeDocumentRoute(app);
}
