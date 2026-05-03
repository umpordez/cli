import type { Express } from 'express';
import express from 'express';

const router = express.Router();

// Phase 3 fills this out — versioned content catalog + HMAC-signed
// asset URLs. Stub for now so makeRoutes() compiles.

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
