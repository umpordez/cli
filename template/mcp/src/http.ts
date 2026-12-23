import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
    StreamableHTTPServerTransport
} from '@modelcontextprotocol/sdk/server/streamableHttp.js';

export interface Auth {
    challenge: string;
    metadata?: object;
    allows(token: string): Promise<boolean>;
}

export interface Access {
    name: string;
    hosts: string[];
    origins: string[];
    maxBodyBytes: number;
    auth?: Auth;
}

export const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
export const METADATA_PATH = '/.well-known/oauth-protected-resource';

const REQUEST_TIMEOUT = 30_000;
const CORS_HEADERS = 'Authorization, Content-Type, MCP-Protocol-Version';

class Refused extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        detail: string,
        readonly headers: Record<string, string> = {}
    ) {
        super(detail);
    }
}

function send(
    res: ServerResponse, status: number, body?: object,
    headers: Record<string, string> = {}
): void {
    res.writeHead(status, {
        ...(body && { 'Content-Type': 'application/json' }),
        ...headers
    });
    res.end(body ? JSON.stringify(body) : undefined);
}

function checkHost(req: IncomingMessage, hosts: string[]): void {
    const host = URL.parse(`http://${req.headers.host ?? ''}`)?.hostname;
    if (!host || !hosts.includes(host)) {
        throw new Refused(403, 'forbidden', 'This host is not served here');
    }
}

function corsFor(
    req: IncomingMessage, origins: string[]
): Record<string, string> {
    const { origin } = req.headers;
    if (!origin) {
        return {};
    }
    if (origins.includes(origin)) {
        return {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Headers': CORS_HEADERS,
            'Access-Control-Allow-Methods': 'GET, POST',
            'Access-Control-Expose-Headers': 'WWW-Authenticate',
            Vary: 'Origin'
        };
    }
    if (!LOOPBACK.includes(URL.parse(origin)?.hostname ?? '')) {
        throw new Refused(403, 'forbidden', 'This origin is not allowed');
    }
    return {};
}

async function checkToken(req: IncomingMessage, auth?: Auth): Promise<void> {
    if (!auth) {
        return;
    }
    const [scheme = '', token = ''] = (req.headers.authorization ?? '')
        .split(' ');
    if (scheme.toLowerCase() !== 'bearer' || !await auth.allows(token)) {
        throw new Refused(401, 'unauthorized', 'A bearer token is needed', {
            'WWW-Authenticate': auth.challenge
        });
    }
}

async function answerMcp(
    makeServer: () => McpServer, access: Access,
    req: IncomingMessage, res: ServerResponse
): Promise<void> {
    if (req.method !== 'POST') {
        throw new Refused(405, 'invalid', 'Only POST', { Allow: 'POST' });
    }
    await checkToken(req, access.auth);
    const server = makeServer();
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
        maxRequestBodySize: access.maxBodyBytes
    });
    res.once('close', () => {
        server.close().catch((err: unknown) => {
            console.error('[mcp] closing a request failed', err);
        });
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
}

async function answer(
    makeServer: () => McpServer, access: Access,
    req: IncomingMessage, res: ServerResponse
): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    checkHost(req, access.hosts);
    const cors = corsFor(req, access.origins);
    for (const [header, value] of Object.entries(cors)) {
        res.setHeader(header, value);
    }
    const { pathname } = new URL(req.url ?? '/', 'http://here');
    const metadata = access.auth?.metadata;

    if (req.method === 'OPTIONS' && cors.Vary) {
        send(res, 204);
        return;
    }
    if (pathname === '/health' && req.method === 'GET') {
        send(res, 200, { ok: true, app: access.name });
        return;
    }
    if (metadata && pathname.startsWith(METADATA_PATH)
        && req.method === 'GET') {
        send(res, 200, metadata);
        return;
    }
    if (pathname === '/mcp') {
        await answerMcp(makeServer, access, req, res);
        return;
    }
    throw new Refused(404, 'notFound', 'There is only /mcp and /health');
}

export function makeHttpServer(
    makeServer: () => McpServer, access: Access
): http.Server {
    const server = http.createServer((req, res) => {
        answer(makeServer, access, req, res).catch((err: unknown) => {
            const route = `[mcp] ${req.method} ${req.url}`;
            if (res.headersSent) {
                console.error(route, err);
                res.destroy();
                return;
            }
            if (err instanceof Refused) {
                console.warn(`${route}: ${err.status} ${err.message}`);
                send(res, err.status, {
                    ok: false, code: err.code, detail: err.message
                }, err.headers);
                return;
            }
            console.error(route, err);
            send(res, 500, { ok: false, code: 'internal' });
        });
    });
    server.requestTimeout = REQUEST_TIMEOUT;
    server.headersTimeout = REQUEST_TIMEOUT;
    return server;
}

export async function listen(
    server: http.Server, host: string, port: number
): Promise<number> {
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, resolve);
    });
    return (server.address() as AddressInfo).port;
}
