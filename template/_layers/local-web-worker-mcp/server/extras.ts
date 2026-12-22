import type { Extra } from './extra.js';
import { mcp } from './mcp/extra.js';
import { worker } from './worker/extra.js';

// The pieces this project has. `umpordez add` writes this file.
export const EXTRAS: Extra[] = [worker, mcp];
