import type { Piece } from './piece.js';
import { mcp } from './mcp/piece.js';
import { tunnel } from './mcp/tunnel.js';

export const PIECES: Piece[] = [mcp, tunnel];
