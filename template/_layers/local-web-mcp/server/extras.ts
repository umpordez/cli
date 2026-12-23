import type { Extra } from './extra.js';
import { mcp } from './apps/mcp/extra.js';
import { tunnel } from './apps/mcp/tunnel.js';

export const EXTRAS: Extra[] = [mcp, tunnel];
