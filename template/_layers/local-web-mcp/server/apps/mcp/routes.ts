import { Router } from 'express';
import type { McpInfo, McpTool } from '#contract/mcp.js';
import { isMcpUp } from './health.js';

export function mcpRoutes(port: number, tools: McpTool[]): Router {
    const router = Router();

    router.get('/', async (_req, res) => {
        const info: McpInfo = { port, up: await isMcpUp(port), tools };
        res.json({ ok: true, ...info });
    });

    return router;
}
