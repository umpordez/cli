import { Router } from 'express';
import type { McpInfo, McpTool } from '../../shared/mcp.js';
import { isMcpUp } from './http.js';

export function mcpRoutes(port: number, tools: McpTool[]): Router {
    const router = Router();

    router.get('/', async (_req, res) => {
        const info: McpInfo = { port, up: await isMcpUp(port), tools };
        res.json({ ok: true, ...info });
    });

    return router;
}
