import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { toNodeHandler } from '@modelcontextprotocol/node';
import {
    createMcpHandler, type McpServerFactory
} from '@modelcontextprotocol/server';
import logger from '#core/logger.js';
import { logCall } from '#core/request-log.js';
import { oneLine } from './call-name.js';
import { bearerOf } from './token.js';

export interface Auth {
    challenge: string;
    metadata?: object;
    allows(token: string): Promise<boolean>;
}

export type ExtraRoute = (
    req: IncomingMessage, res: ServerResponse, url: URL
) => Promise<boolean>;

export interface Access {
    name: string;
    hosts: string[];
    origins: string[];
    maxBodyBytes: number;
    auth?: Auth | undefined;
    extraRoute?: ExtraRoute;
    area?: string;
}

export const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
export const METADATA_PATH = '/.well-known/oauth-protected-resource';

const REQUEST_TIMEOUT = 30_000;
const CORS_HEADERS = 'Authorization, Content-Type, MCP-Protocol-Version, '
    + 'Mcp-Method, Mcp-Name';

export type Handle = ReturnType<typeof toNodeHandler>;

export function makeHandler(
    makeServer: McpServerFactory,
    { area = 'mcp', maxBodyBytes }:
        Partial<Pick<Access, 'area' | 'maxBodyBytes'>> = {}
): Handle {
    return toNodeHandler(createMcpHandler(makeServer, {
        responseMode: 'json',
        ...maxBodyBytes && { maxRequestBodySize: maxBodyBytes },
        maxSubscriptions: 0,
        onerror: err => logger.warn(`{${area}} ${oneLine(err.message)}`)
    }));
}

export class Refused extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        detail: string,
        readonly headers: Record<string, string> = {}
    ) {
        super(detail);
    }
}

export function send(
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
    const token = bearerOf(req.headers.authorization);
    if (!token || !await auth.allows(token)) {
        throw new Refused(401, 'unauthorized', 'A bearer token is needed', {
            'WWW-Authenticate': auth.challenge
        });
    }
}

async function answerMcp(
    handle: Handle, access: Access,
    req: IncomingMessage, res: ServerResponse
): Promise<void> {
    await checkToken(req, access.auth);
    if (req.method !== 'POST') {
        throw new Refused(405, 'invalid', 'Only POST', { Allow: 'POST' });
    }
    await handle(req as Parameters<Handle>[0], res);
}

async function answer(
    handle: Handle, access: Access,
    req: IncomingMessage, res: ServerResponse
): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    checkHost(req, access.hosts);
    const cors = corsFor(req, access.origins);
    for (const [header, value] of Object.entries(cors)) {
        res.setHeader(header, value);
    }
    const url = new URL(req.url ?? '/', 'http://here');
    const { pathname } = url;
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
    if (await access.extraRoute?.(req, res, url)) {
        return;
    }
    if (pathname === '/mcp') {
        await answerMcp(handle, access, req, res);
        return;
    }
    throw new Refused(404, 'notFound', 'There is only /mcp and /health');
}

const pathOf = ({ url = '/' }: IncomingMessage): string =>
    URL.parse(url, 'http://here')?.pathname ?? '?';

export function makeHttpServer(
    makeServer: McpServerFactory, access: Access
): http.Server {
    const { area = 'mcp' } = access;
    const handle = makeHandler(makeServer, access);
    const server = http.createServer((req, res) => {
        const started = Date.now();
        const path = pathOf(req);
        const route = `{${area}} ${req.socket.remoteAddress} `
            + `${req.method} ${path}`;
        res.on('close', () => logCall({
            call: route, started,
            status: res.writableFinished ? res.statusCode : undefined,
            isRoutine: req.method === 'GET' && path === '/health'
        }));
        answer(handle, access, req, res).catch((err: unknown) => {
            if (res.headersSent) {
                logger.error(route, err);
                res.destroy();
                return;
            }
            if (err instanceof Refused) {
                logger.warn(`${route}: ${err.status} ${err.message}`);
                send(res, err.status, {
                    ok: false, code: err.code, detail: err.message
                }, err.headers);
                return;
            }
            logger.error(route, err);
            send(res, 500, { ok: false, code: 'internal' });
        });
    });
    server.requestTimeout = REQUEST_TIMEOUT;
    server.headersTimeout = REQUEST_TIMEOUT;
    return server;
}

function portError(
    err: NodeJS.ErrnoException, port: number, portEnv: string
): Error {
    if (err.code === 'EADDRINUSE') {
        return new Error(`Port ${port} is in use. Is it already running? `
            + `Otherwise set ${portEnv} to a free one.`, { cause: err });
    }
    if (err.code === 'ERR_SOCKET_BAD_PORT') {
        return new Error(`${portEnv} is not a port. Use a number, like 6000.`, {
            cause: err
        });
    }
    return err;
}

export async function listen(
    server: http.Server, host: string, port: number, portEnv = 'the port'
): Promise<number> {
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, resolve);
    }).catch((err: NodeJS.ErrnoException) => {
        throw portError(err, port, portEnv);
    });
    return (server.address() as AddressInfo).port;
}
