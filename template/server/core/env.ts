/**
 * Loads server/.env. Import it first in every entry point: imports run
 * before any other code, and some modules read process.env as they load.
 */
import dotenv from 'dotenv';
import path from 'node:path';
import dirname from '#root/dirname.js';

dotenv.config({ path: path.resolve(dirname, '.env'), quiet: true });

// All server-side dates use UTC. Don't let the host's TZ leak into
// timestamps written to the DB or formatted in logs — frontends do
// their own conversion.
process.env.TZ = 'UTC';
