import assert from 'node:assert/strict';
import http from 'node:http';
import { test, type TestContext } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { sameToken } from '#mcp/auth.js';
import { readConfig } from '#mcp/config.js';
import { listen, makeHttpServer } from '#mcp/runtime/http.js';
import type { Logger } from '#core/logger.js';
import { makeRegistry, NAME } from '#mcp/registry.js';
import { PACKAGE } from '#core/package.js';
import { makeServer } from '#mcp/runtime/server.js';

const TOKEN = 'a-token-of-the-test-that-is-long-enough';
const SITE = 'https://app.example.com';

const hello = {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: {
        protocolVersion: '2025-06-18', capabilities: {},
        clientInfo: { name: 'test', version: '1' }
    }
};

interface Asked {
    method?: string;
    path?: string;
    headers?: Record<string, string>;
    body?: string;
}

async function serving(
    t: TestContext, env: Record<string, string> = {}
): Promise<(asked?: Asked) => Promise<Response>> {
    t.mock.method(console, 'warn', () => {});
    t.mock.method(console, 'log', () => {});
    const config = readConfig(env);
    const parts = makeRegistry(config);
    const server = makeHttpServer(() => makeServer(parts), config.access);
    const port = await listen(server, '127.0.0.1', 0);
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
    return ({
        method = 'POST', path = '/mcp', headers = {},
        body = JSON.stringify(hello)
    } = {}) => fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            ...headers
        },
        ...method === 'POST' && { body }
    });
}

async function answered(response: Response): Promise<unknown> {
    const text = await response.text();
    return JSON.parse(/^data: (.+)$/m.exec(text)?.[1] ?? text);
}

test('http: with no token set, this computer gets in', async t => {
    const ask = await serving(t);

    const first = await ask();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('mcp-session-id'), null);
    assert.equal(first.headers.get('access-control-allow-origin'), null);
    assert.match(first.headers.get('cache-control') ?? '', /^no-/);
    const { result } = await answered(first) as {
        result: { serverInfo: { name: string } };
    };
    assert.equal(result.serverInfo.name, NAME);

    const noted = await ask({ body: JSON.stringify({
        jsonrpc: '2.0', method: 'notifications/initialized'
    }) });
    assert.equal(noted.status, 202);

    const listed = await ask({ body: JSON.stringify({
        jsonrpc: '2.0', id: 2, method: 'tools/list'
    }) });
    const { result: { tools } } = await answered(listed) as {
        result: { tools: { name: string }[] };
    };
    assert.ok(tools.some(tool => tool.name === 'find_notes'));
});

test('http: /health says who answers, and nothing else', async t => {
    const ask = await serving(t, { {{ENV_PREFIX}}_MCP_TOKEN: TOKEN });
    const health = await ask({ method: 'GET', path: '/health' });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await health.json(), { ok: true, app: PACKAGE });
    assert.equal((await ask({ method: 'GET', path: '/' })).status, 404);
});

test('http: with a token set, only who sends it gets in', async t => {
    const ask = await serving(t, { {{ENV_PREFIX}}_MCP_TOKEN: TOKEN });
    const bearer = (token: string) =>
        ({ headers: { Authorization: `Bearer ${token}` } });

    const none = await ask();
    assert.equal(none.status, 401);
    assert.equal(none.headers.get('www-authenticate'), 'Bearer');
    assert.deepEqual(await none.json(), {
        ok: false, code: 'unauthorized', detail: 'A bearer token is needed'
    });
    assert.equal((await ask(bearer(`${TOKEN}x`))).status, 401);
    assert.equal((await ask(bearer(TOKEN.slice(0, -1)))).status, 401);
    assert.equal((await ask({
        headers: { Authorization: `Basic ${TOKEN}` }
    })).status, 401);
    assert.equal((await ask(bearer(TOKEN))).status, 200);

    assert.ok(sameToken(TOKEN, TOKEN));
    assert.ok(!sameToken('', TOKEN));
});

test('http: a page of another site is refused, a listed one gets CORS',
    async t => {
        const ask = await serving(t, {
            {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: SITE
        });

        const evil = await ask({ headers: { Origin: 'https://evil.example' } });
        assert.equal(evil.status, 403);
        assert.equal(evil.headers.get('access-control-allow-origin'), null);
        assert.equal(
            (await ask({ headers: { Origin: 'null' } })).status, 403
        );
        assert.equal((await ask({
            method: 'GET', path: '/health',
            headers: { Origin: 'https://evil.example' }
        })).status, 403);

        const local = await ask({
            headers: { Origin: 'http://localhost:5173' }
        });
        assert.equal(local.status, 200);
        assert.equal(local.headers.get('access-control-allow-origin'), null);

        const listed = await ask({ headers: { Origin: SITE } });
        assert.equal(listed.status, 200);
        assert.equal(listed.headers.get('access-control-allow-origin'), SITE);
        assert.equal(listed.headers.get('vary'), 'Origin');
        const refused = await ask({ method: 'GET', headers: { Origin: SITE } });
        assert.equal(refused.status, 405);
        assert.equal(refused.headers.get('access-control-allow-origin'), SITE);
        const preflight = await ask({
            method: 'OPTIONS', headers: { Origin: SITE }
        });
        assert.equal(preflight.status, 204);
        assert.match(
            preflight.headers.get('access-control-allow-headers') ?? '',
            /Authorization/
        );
    });

test('http: a domain of someone else that points here is refused',
    async t => {
        const ask = await serving(t, {
            {{ENV_PREFIX}}_MCP_ALLOWED_HOSTS: 'mcp.example.com',
            {{ENV_PREFIX}}_MCP_TOKEN: TOKEN
        });
        const address = (await ask({ method: 'GET', path: '/health' })).url;
        const withHost = (host: string) => new Promise<number>(done => {
            http.request(address, { headers: { Host: host } },
                response => {
                    response.resume();
                    done(response.statusCode ?? 0);
                }).end();
        });

        assert.equal(await withHost('evil.example'), 403);
        assert.equal(await withHost('mcp.example.com'), 200);
        assert.equal(await withHost('mcp.example.com:8443'), 200);
        assert.equal(await withHost('localhost:1'), 200);
    });

test('http: only a JSON POST of a fair size is read', async t => {
    const ask = await serving(t, { {{ENV_PREFIX}}_MCP_MAX_BODY_KB: '1' });

    const stream = await ask({ method: 'GET' });
    assert.equal(stream.status, 405);
    assert.equal(stream.headers.get('allow'), 'POST');
    assert.equal((await ask({ method: 'DELETE' })).status, 405);

    assert.equal((await ask({
        headers: { 'Content-Type': 'text/plain' }
    })).status, 415);
    assert.equal((await ask({
        body: JSON.stringify({ ...hello, padding: 'x'.repeat(2048) })
    })).status, 413);

    const broken = await ask({ body: '{ not json' });
    assert.equal(broken.status, 400);
    const { error } = await broken.json() as { error: { code: number } };
    assert.equal(error.code, -32700);

    assert.equal((await ask({
        headers: { 'MCP-Protocol-Version': '1999-01-01' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })
    })).status, 400);
    assert.equal((await ask({
        headers: { Accept: 'text/html' }
    })).status, 406);
});

async function logging(t: TestContext) {
    const lines: string[] = [];
    const write = (level: string) => (message: string | Error) => {
        lines.push(`${level} ${String(message)}`);
    };
    const log: Logger = {
        debug: write('debug'),
        info: write('info'),
        warn: write('warn'),
        error: write('error')
    };
    const { access } = readConfig({});
    const server = makeHttpServer(
        () => new Promise(() => {}),
        { ...access, log }
    );
    const port = await listen(server, '127.0.0.1', 0);
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
    const get = (path: string, headers: http.OutgoingHttpHeaders = {}) =>
        new Promise<void>((done, fail) => {
            http.get({ host: '127.0.0.1', port, path, headers }, res => {
                res.resume().on('end', done);
            }).on('error', fail);
        });
    const until = async (count: number) => {
        const limit = Date.now() + 5000;
        while (lines.length < count && Date.now() < limit) {
            await sleep(5);
        }
        assert.equal(lines.length, count, lines.join('\n'));
        return lines;
    };
    return { port, server, get, until };
}

test('http: each request is a line, and never its query', async t => {
    const { get, until } = await logging(t);
    await get('/health?state=secret', { Host: 'evil.example' });
    const [reason = '', line = ''] = await until(2);
    assert.match(reason,
        /^warn \[mcp\] 127\.0\.0\.1 GET \/health: 403 This host/);
    assert.match(line, new RegExp('^warn \\[mcp\\] '
        + '127\\.0\\.0\\.1 GET /health : http=403 \\d+ms$'));
});

test('http: the calls to /health are lines of debug', async t => {
    const { get, until } = await logging(t);
    await get('/health');
    assert.match((await until(1))[0] ?? '',
        /^debug \[mcp\] 127\.0\.0\.1 GET \/health : http=200 \d+ms/);
});

test('http: a call the client gave up on is a line too', async t => {
    const { port, server, until } = await logging(t);
    const asked = http.request({
        host: '127.0.0.1', port, path: '/mcp?a=1', method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream'
        }
    });
    asked.on('error', () => {});
    asked.end(JSON.stringify(hello));
    await new Promise(done => server.once('request', done));
    asked.destroy();
    assert.match((await until(1))[0] ?? '',
        /^info \[mcp\] 127\.0\.0\.1 POST \/mcp : closed \d+ms/);
});
