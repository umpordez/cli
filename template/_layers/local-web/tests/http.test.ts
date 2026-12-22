import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handleError, listen, makeApp } from '../server/http.js';

let server: http.Server;
let port: number;

before(async () => {
    const app = makeApp();
    app.get('/thing', (_req, res) => {
        res.json({ ok: true });
    });
    app.post('/thing', (_req, res) => {
        res.json({ ok: true });
    });
    app.use(handleError('test'));
    server = http.createServer(app);
    port = await listen(server, 0);
});

after(() => {
    server?.close();
});

async function statusOf(
    method: string, headers: Record<string, string> = {}
): Promise<number> {
    const response = await fetch(`http://127.0.0.1:${port}/thing`, {
        method, headers
    });
    await response.arrayBuffer();
    return response.status;
}

test('a page of another site cannot write here', async () => {
    assert.equal(await statusOf('POST'), 200);
    assert.equal(
        await statusOf('POST', { Origin: `http://localhost:${port}` }), 200
    );
    assert.equal(
        await statusOf('POST', { Origin: 'http://127.0.0.1:5173' }), 200
    );
    assert.equal(
        await statusOf('POST', { Origin: 'https://evil.example' }), 403
    );
    assert.equal(
        await statusOf('POST', { Origin: 'http://localhost.evil.example' }),
        403
    );
    assert.equal(await statusOf('POST', { Origin: 'null' }), 403);
    assert.equal(
        await statusOf('GET', { Origin: 'https://evil.example' }), 200
    );
});
