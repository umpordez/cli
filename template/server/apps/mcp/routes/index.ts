import type { Express } from 'express';
import makeHealthRoute from './health.js';
import makeMcpRoute from './mcp.js';

export default function makeRoutes(app: Express): void {
    makeHealthRoute(app);
    makeMcpRoute(app);
}
