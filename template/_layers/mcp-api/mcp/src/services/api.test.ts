import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { ZodError } from 'zod';
import { ToolError } from '../errors.js';
import { HttpApi, readApiUrl } from './api.js';

async function serving(
    t: TestContext, answer: http.RequestListener
): Promise<string> {
    const server = http.createServer(answer);
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const unavailable = (says: RegExp) => (err: unknown): boolean =>
    err instanceof ToolError && err.code === 'unavailable'
        && says.test(err.message);

test('api: gives the JSON of a path of the API', async t => {
    const url = await serving(t, (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, path: req.url }));
    });
    assert.deepEqual(
        await new HttpApi(url).get('/site/health'),
        { ok: true, path: '/site/health' }
    );
});

test('api: one that is down, slow or refuses is unavailable', async t => {
    t.mock.method(console, 'error', () => {});
    const refusing = await serving(t, (_req, res) => {
        res.statusCode = 503;
        res.end();
    });
    const slow = await serving(t, () => {});

    await assert.rejects(
        new HttpApi(refusing).get('/site/health'), unavailable(/503/)
    );
    await assert.rejects(
        new HttpApi(slow, 50).get('/site/health'),
        unavailable(/does not answer/)
    );
    await assert.rejects(
        new HttpApi('http://127.0.0.1:1').get('/site/health'),
        unavailable(/does not answer/)
    );
});

test('api: never asks another server', async () => {
    const api = new HttpApi('http://127.0.0.1:1');
    await assert.rejects(
        api.get('https://evil.example/steal'), /is not a path/
    );
    await assert.rejects(api.get('//evil.example/steal'), /is not a path/);
});

test('api: its address is the public API, or the one set', () => {
    assert.equal(readApiUrl({}), 'http://localhost:{{SITE_API_PORT}}');
    assert.equal(
        readApiUrl({ {{ENV_PREFIX}}_MCP_API_URL: 'https://api-site.example.com' }),
        'https://api-site.example.com'
    );
    assert.throws(
        () => readApiUrl({ {{ENV_PREFIX}}_MCP_API_URL: 'file:///etc/passwd' }),
        ZodError
    );
});
