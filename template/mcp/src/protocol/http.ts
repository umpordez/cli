import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
    IncomingMessage, RequestListener, ServerResponse
} from 'node:http';
import { parseError, VERSIONS, type Mcp } from './server.js';

export interface HttpAccess {
    name: string;
    hosts?: string[];
    origins?: string[];
    token?: string;
    maxBodyBytes?: number;
}

export const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

const MAX_BODY_BYTES = 1024 * 1024;
const CORS_HEADERS = [
    'Authorization', 'Content-Type', 'Mcp-Session-Id', 'MCP-Protocol-Version'
].join(', ');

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

const digest = (text: string): Buffer =>
    createHash('sha256').update(text).digest();

export function sameToken(given: string, expected: string): boolean {
    return timingSafeEqual(digest(given), digest(expected));
}

function send(
    res: ServerResponse, status: number, body?: object,
    headers: Record<string, string> = {}
): void {
    res.writeHead(status, {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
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
            'Access-Control-Allow-Methods': 'POST',
            'Access-Control-Expose-Headers': 'Mcp-Session-Id',
            Vary: 'Origin'
        };
    }
    if (!LOOPBACK.includes(URL.parse(origin)?.hostname ?? '')) {
        throw new Refused(403, 'forbidden', 'This origin is not allowed');
    }
    return {};
}

function checkToken(req: IncomingMessage, token: string | undefined): void {
    if (!token) {
        return;
    }
    const [scheme = '', given = ''] = (req.headers.authorization ?? '')
        .split(' ');
    if (scheme.toLowerCase() !== 'bearer' || !sameToken(given, token)) {
        throw new Refused(401, 'unauthorized', 'A bearer token is needed', {
            'WWW-Authenticate': 'Bearer'
        });
    }
}

async function readJson(
    req: IncomingMessage, limit: number
): Promise<unknown> {
    const [type = ''] = (req.headers['content-type'] ?? '').split(';');
    if (type.trim().toLowerCase() !== 'application/json') {
        throw new Refused(415, 'invalid', 'Send application/json');
    }
    const tooLong = new Refused(
        413, 'invalid', `The body is over ${limit} bytes`,
        { Connection: 'close' }
    );
    if (Number(req.headers['content-length'] ?? 0) > limit) {
        throw tooLong;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
        const piece = chunk as Buffer;
        size += piece.length;
        if (size > limit) {
            throw tooLong;
        }
        chunks.push(piece);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function answerMcp(
    mcp: Mcp, access: HttpAccess, req: IncomingMessage, res: ServerResponse,
    cors: Record<string, string>
): Promise<void> {
    if (req.method !== 'POST') {
        throw new Refused(405, 'invalid', 'Only POST', { Allow: 'POST' });
    }
    checkToken(req, access.token);
    const version = req.headers['mcp-protocol-version'];
    if (typeof version === 'string' && !VERSIONS.includes(version)) {
        throw new Refused(400, 'invalid', `MCP ${version} is unknown`);
    }
    let message: unknown;
    try {
        message = await readJson(req, access.maxBodyBytes ?? MAX_BODY_BYTES);
    } catch (err) {
        if (err instanceof SyntaxError) {
            send(res, 400, parseError(), cors);
            return;
        }
        throw err;
    }
    const isFirst = (message as { method?: unknown } | null)?.method
        === 'initialize';
    const session = req.headers['mcp-session-id'];
    const client = isFirst
        ? randomUUID()
        : typeof session === 'string' ? session : '';
    const reply = await mcp.receive(message, client);
    if (!reply) {
        send(res, 202, undefined, cors);
        return;
    }
    send(res, 200, reply, {
        ...cors, ...(isFirst && { 'Mcp-Session-Id': client })
    });
}

async function answer(
    mcp: Mcp, access: HttpAccess, req: IncomingMessage, res: ServerResponse
): Promise<void> {
    checkHost(req, access.hosts ?? LOOPBACK);
    const cors = corsFor(req, access.origins ?? []);
    const { pathname } = new URL(req.url ?? '/', 'http://here');

    if (req.method === 'OPTIONS' && cors.Vary) {
        send(res, 204, undefined, cors);
        return;
    }
    if (pathname === '/health' && req.method === 'GET') {
        send(res, 200, { ok: true, app: access.name }, cors);
        return;
    }
    if (pathname === '/mcp') {
        await answerMcp(mcp, access, req, res, cors);
        return;
    }
    throw new Refused(404, 'notFound', 'There is only /mcp and /health');
}

export function makeHttpHandler(
    mcp: Mcp, access: HttpAccess
): RequestListener {
    return (req, res) => {
        answer(mcp, access, req, res).catch((err: unknown) => {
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
    };
}
