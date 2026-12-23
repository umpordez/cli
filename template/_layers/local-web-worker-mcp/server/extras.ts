import type { Extra } from './extra.js';
import { mcp } from './mcp/extra.js';
import { tunnel } from './mcp/tunnel.js';
import { worker } from './worker/extra.js';

export const EXTRAS: Extra[] = [worker, mcp, tunnel];
