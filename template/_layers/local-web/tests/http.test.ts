import { after, before, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { handleError, listen, makeApp } from '#apps-shared/http.js';

let server: http.Server;
let port: number;

before(async () => {
    const app = makeApp('test');
    app.get('/health', (req, res) => {
        res.status(req.query.down ? 503 : 200).json({});
    });
    app.get('/slow', () => {});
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

function logged(t: TestContext): (count: number) => Promise<string[]> {
    const lines: string[] = [];
    for (const method of ['log', 'debug', 'warn', 'error'] as const) {
        t.mock.method(console, method, (line: string) => {
            if (line.includes(' : ')) {
                lines.push(`${method} ${line}`);
            }
        });
    }
    return async count => {
        const until = Date.now() + 5000;
        while (lines.length < count && Date.now() < until) {
            await sleep(5);
        }
        assert.equal(lines.length, count, lines.join('\n'));
        return lines;
    };
}

const send = (
    path: string, headers: http.OutgoingHttpHeaders = {}
) => new Promise<void>((done, fail) => {
    http.get({ host: '127.0.0.1', port, path, headers }, res => {
        res.resume().on('end', done);
    }).on('error', fail);
});

test('each request is a line, also the one that is refused', async t => {
    const lines = logged(t);
    await send('/thing?page=2');
    await lines(1);
    await send('/thing', { Host: 'evil.example' });
    const [answered = '', refused = ''] = await lines(2);
    assert.match(answered, new RegExp('^log \\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z '
        + '~ \\{info\\} r=\\w{8} \\{test\\} GET /thing\\?page=2 '
        + ': http=200 \\d+ms$'));
    assert.match(refused, /^warn .* \{test\} GET \/thing : http=403 \d+ms$/);
});

test('health and the files of a page are lines only if they fail',
    async t => {
        const { DEBUG } = process.env;
        t.after(() => {
            process.env.DEBUG = DEBUG ?? '';
        });
        delete process.env.DEBUG;
        const lines = logged(t);
        const script = { 'Sec-Fetch-Dest': 'script' };
        await send('/health');
        await send('/thing', script);
        await send('/health?down=1');
        await lines(1);
        await send('/missing.js', script);
        const [down = '', missing = ''] = await lines(2);
        assert.match(down, /^error .* GET \/health\?down=1 : http=503 /);
        assert.match(missing, /^warn .* GET \/missing\.js : http=404 /);

        process.env.DEBUG = '1';
        await send('/health');
        assert.match((await lines(3))[2] ?? '', /^debug .*\/health : http=200 /);
    });

test('a broken body is not written down', async t => {
    const written: string[] = [];
    t.mock.method(console, 'warn', (line: string) => {
        written.push(line);
    });
    const { status } = await fetch(`http://127.0.0.1:${port}/thing`, {
        method: 'POST', body: 'a-secret',
        headers: { 'Content-Type': 'application/json' }
    });
    assert.equal(status, 400);
    assert.match(written.join('\n'), /the body is not JSON/);
    assert.doesNotMatch(written.join('\n'), /a-secret/);
});

test('a request the client gave up on is a line too', async t => {
    const lines = logged(t);
    const asked = http.get({ host: '127.0.0.1', port, path: '/slow' });
    asked.on('error', () => {});
    await new Promise(done => server.once('request', done));
    asked.destroy();
    const [line = ''] = await lines(1);
    assert.match(line, /^log .* \{test\} GET \/slow : closed \d+ms$/);
});
