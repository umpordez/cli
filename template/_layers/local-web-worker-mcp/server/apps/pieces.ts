import type { Piece } from './piece.js';
import { mcp } from './mcp/piece.js';
import { tunnel } from './mcp/tunnel.js';
import { worker } from './worker/piece.js';

export const PIECES: Piece[] = [worker, mcp, tunnel];
