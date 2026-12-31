import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { withLogId } from '#core/logger.js';
import { logOutgoing } from '#core/outgoing-log.js';

const KEY = 'x8Kq2LmP0aZ4rT6vW1yB3nCd';

async function outside(t: TestContext) {
    logOutgoing();
    logOutgoing();
    const lines: string[] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
        t.mock.method(console, level, (line: string) => {
            if (line.includes('{out}')) {
                lines.push(line.replace(/^.* ~ /, ''));
            }
        });
    }
    const server = http.createServer((req, res) => {
        if (req.url === '/slow') {
            return;
        }
        res.statusCode = req.url === '/missing' ? 404 : 200;
        res.end('ok');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
    const { port } = server.address() as AddressInfo;
    return { lines, server, url: `http://127.0.0.1:${port}` };
}

const read = async (url: string, signal?: AbortSignal): Promise<string> =>
    (await fetch(url, signal ? { signal } : {})).text();

test('out: a fetch is a line, with no query and no key', async t => {
    const { lines, url } = await outside(t);
    await read(`${url}/hooks/${KEY}?token=abc`);
    await read(`${url}/missing`);
    assert.equal(lines.length, 2, lines.join('\n'));
    assert.match(lines[0] ?? '', new RegExp('^\\{info\\} r=\\w{8} '
        + '\\{out\\} GET 127\\.0\\.0\\.1:\\d+/hooks/\\[redacted\\] '
        + ': http=200 \\d+ms$'));
    assert.match(lines[1] ?? '', /^\{warn\} .*\/missing : http=404 \d+ms$/);
});

test('out: a call of node:http is a line, as the ones of an SDK', async t => {
    const { lines, url } = await outside(t);
    const [res] = await once(http.get(`${url}/file?X-Amz-Signature=abc`),
        'response') as [http.IncomingMessage];
    res.resume();
    await once(res, 'end');
    assert.equal(lines.length, 1);
    assert.match(lines[0] ?? '',
        /\{out\} GET 127\.0\.0\.1:\d+\/file : http=200 \d+ms$/);
});

test('out: no answer is an error, with the reason', async t => {
    const { lines, url, server } = await outside(t);
    const patience = new AbortController();
    server.once('request', () => patience.abort(
        new DOMException('it took too long', 'TimeoutError')
    ));
    await assert.rejects(read(`${url}/slow`, patience.signal));
    assert.equal(lines.length, 1);
    assert.match(lines[0] ?? '',
        /^!error! .*\/slow : failed \d+ms it took too long/);
});

test('out: each line has the id of who asked, on a shared socket',
    async t => {
        const { lines, url } = await outside(t);
        await Promise.all([1, 2, 3].map(n =>
            withLogId(() => read(`${url}/warm-${n}`), `first-${n}`)));
        await Promise.all([1, 2, 3].map(n =>
            withLogId(() => read(`${url}/again-${n}`), `again-${n}`)));
        for (const n of [1, 2, 3]) {
            assert.ok(lines.some(line =>
                line.includes(`r=again-${n} `)
                && line.includes(`/again-${n} :`)), lines.join('\n'));
        }
    });
