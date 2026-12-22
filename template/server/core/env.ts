import dotenv from 'dotenv';
import path from 'node:path';
import dirname from '#root/dirname.js';

dotenv.config({ path: path.resolve(dirname, '.env'), quiet: true });

process.env.TZ = 'UTC';
