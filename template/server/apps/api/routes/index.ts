import type { Express } from 'express';
import makeAuthRoute from './auth.js';
//: if apple
import makeAppleRoute from './auth-apple.js';
//: end
//: if google
import makeGoogleRoute from './auth-google.js';
//: end
import makeUserRoute from './user.js';
//: if mcpServer server
import makeMcpTokensRoute from './mcp-tokens.js';
//: end
import makeAccountRoute from './account.js';
import makeAdminRoute from './admin.js';
import makeFilesRoute from './files.js';
//: if sync
import makeBackupRoute from './backup.js';
import makeContentRoute from './content.js';
import makeHealthRoute from './health.js';
//: end
//: if iap
import makeIapRoute from './iap.js';
//: end
import makeStatusRoute from './status.js';

export default function makeRoutes(app: Express): void {
    makeStatusRoute(app);
    makeAuthRoute(app);
    //: if apple
    makeAppleRoute(app);
    //: end
    //: if google
    makeGoogleRoute(app);
    //: end
    makeUserRoute(app);
    //: if mcpServer server
    makeMcpTokensRoute(app);
    //: end
    makeAccountRoute(app);
    makeAdminRoute(app);
    makeFilesRoute(app);

    //: if sync
    makeBackupRoute(app);
    makeContentRoute(app);
    makeHealthRoute(app);
    //: end
    //: if iap
    makeIapRoute(app);
    //: end
}
