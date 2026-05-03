import type { Express } from 'express';
import express from 'express';

const router = express.Router();

// Phase 6 fills this out — Apple Health / Health Connect sync sink.
// Stub for now so makeRoutes() compiles.

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
