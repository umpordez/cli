import type { Express } from 'express';
import express from 'express';

const router = express.Router();

// Phase 4 fills this out — receipt validation + premium flag flips.
// Stub for now so makeRoutes() compiles.

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
