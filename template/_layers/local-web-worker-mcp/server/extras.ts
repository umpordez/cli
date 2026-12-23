import type { Extra } from './extra.js';
import { mcp } from './apps/mcp/extra.js';
import { tunnel } from './apps/mcp/tunnel.js';
import { worker } from './apps/worker/extra.js';

export const EXTRAS: Extra[] = [worker, mcp, tunnel];
