import type { RequestListener } from 'node:http';
import { makeHttpHandler } from './protocol/http.js';
import type { Mcp } from './protocol/server.js';

export const NAME = '{{PROJECT_SLUG}}-mcp';

const TIMEOUT = 1500;

export function makeMcpHttp(mcp: Mcp): RequestListener {
    return makeHttpHandler(mcp, { name: NAME });
}

export async function isMcpUp(port: number): Promise<boolean> {
    const answer = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(TIMEOUT)
    }).then(response => response.json()).catch(() => null);
    return (answer as { app?: string } | null)?.app === NAME;
}
