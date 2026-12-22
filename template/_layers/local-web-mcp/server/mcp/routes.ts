import { Router } from 'express';
import type { McpInfo, McpTool } from '../../shared/mcp.js';
import { isMcpUp } from './http.js';

/**
 * Mounted on /api/mcp: what the person's own AI app can do here, for
 * the web app to show. It is not MCP itself: that is
 * `{{PROJECT_SLUG}} mcp`.
 */
export function mcpRoutes(port: number, tools: McpTool[]): Router {
    const router = Router();

    router.get('/', async (_req, res) => {
        const info: McpInfo = { port, up: await isMcpUp(port), tools };
        res.json({ ok: true, ...info });
    });

    return router;
}
