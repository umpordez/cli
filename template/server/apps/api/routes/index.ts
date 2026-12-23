import type { Express } from 'express';
import makeAuthRoute from './auth.js';
import makeUserRoute from './user.js';
//: if mcpServer server
import makeMcpTokensRoute from './mcp-tokens.js';
//: end
import makeAccountRoute from './account.js';
import makeAdminRoute from './admin.js';
import makeFilesRoute from './files.js';
import makeBackupRoute from './backup.js';
import makeContentRoute from './content.js';
import makeIapRoute from './iap.js';
import makeHealthRoute from './health.js';
import makeStatusRoute from './status.js';

export default function makeRoutes(app: Express): void {
    makeStatusRoute(app);
    makeAuthRoute(app);
    makeUserRoute(app);
    //: if mcpServer server
    makeMcpTokensRoute(app);
    //: end
    makeAccountRoute(app);
    makeAdminRoute(app);
    makeFilesRoute(app);

    makeBackupRoute(app);
    makeContentRoute(app);
    makeIapRoute(app);
    makeHealthRoute(app);
}
