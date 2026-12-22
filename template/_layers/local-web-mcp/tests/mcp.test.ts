import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { text } from 'node:stream/consumers';
import { test } from 'node:test';
import knex from 'knex';
import { z } from 'zod';
import { openDatabase } from '../server/db.js';
import { HttpError } from '../server/errors.js';
import { listen } from '../server/http.js';
import { makeMcp } from '../server/mcp/app.js';
import { isMcpUp, makeMcpHttp } from '../server/mcp/http.js';
import { VERSIONS, type Reply } from '../server/mcp/protocol/server.js';
import { serveStdio } from '../server/mcp/protocol/stdio.js';
import { tool } from '../server/mcp/protocol/tool.js';
import { ROOT, VERSION } from '../server/root.js';
import { makeTools } from '../server/tools.js';
import { LOCALES, resources } from '../web/src/i18n/locales/index.js';

// Only the test of the real tools opens a database: the others list
// them, or run ones that are made up. It is one of its own: the tests
// of items run at the same time, and count what is in theirs.
const DATABASE = `${process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/{{DB_NAME}}_test'}_mcp`;

const double = tool({
    name: 'double', about: 'Doubles',
    input: z.object({ n: z.number() }),
    run: async ({ n }) => n * 2
});

const gone = tool({
    name: 'gone', about: 'Never finds it', changes: true,
    input: z.object({}),
    run: async () => {
        throw new HttpError('notFound', 404);
    }
});

/** Answers when it is stopped, and never before. */
const slow = tool({
    name: 'slow', about: 'Waits',
    input: z.object({}),
    run: (_input, signal) => new Promise((_done, stop) => {
        signal.addEventListener('abort', () => stop(signal.reason));
    })
});

const fakes = () => makeMcp([double, gone, slow]);

const ask = (id: number, method: string, params?: object) =>
    ({ jsonrpc: '2.0', id, method, params });

const hello = ask(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {},
    clientInfo: { name: 'test', version: '1' }
});

/** What a tool answered, as the AI app gets it. */
function told(reply: Reply | null): { text: string; isError: boolean } {
    const { content: [{ text }], isError } = reply?.result as {
        content: { text: string }[]; isError: boolean;
    };
    return { text, isError };
}

test('mcp: says who it is, in the version the app speaks', async () => {
    const mcp = fakes();
    const { result } = await mcp.receive(hello) as { result: {
        protocolVersion: string; instructions: string;
        serverInfo: object; capabilities: object;
    }; };
    assert.equal(result.protocolVersion, '2025-06-18');
    assert.deepEqual(
        result.serverInfo, { name: '{{PROJECT_SLUG}}', version: VERSION }
    );
    assert.deepEqual(Object.keys(result.capabilities), ['tools', 'prompts']);
    assert.match(result.instructions, /find_items/);

    // One it does not know is answered with the newest it does.
    const next = await mcp.receive(ask(2, 'initialize', {
        protocolVersion: '2099-01-01'
    })) as { result: { protocolVersion: string } };
    assert.equal(next.result.protocolVersion, VERSIONS[0]);

    assert.deepEqual((await mcp.receive(ask(3, 'ping')))?.result, {});
    assert.equal(await mcp.receive({
        jsonrpc: '2.0', method: 'notifications/initialized'
    }), null);
});

test('mcp: every tool of the app is listed, with what it takes', async () => {
    // Never connected to: listing asks nothing of the database.
    const none = knex({ client: 'pg', connection: { database: 'none' } });
    const tools = makeTools(none);
    const { result } = await makeMcp(tools).receive(ask(1, 'tools/list')) as {
        result: { tools: {
            name: string; description: string;
            inputSchema: {
                type: string; properties: object; required?: string[];
            };
            annotations: { readOnlyHint: boolean };
        }[]; };
    };
    assert.deepEqual(
        result.tools.map(({ name }) => name), tools.map(({ name }) => name)
    );
    for (const one of result.tools) {
        assert.equal(one.inputSchema.type, 'object', one.name);
        assert.ok(one.inputSchema.properties, one.name);
        assert.ok(!('$schema' in one.inputSchema), one.name);
        assert.ok(one.description.length > 40, one.name);
        // What an AI app can do, on the page of the web app.
        for (const locale of LOCALES) {
            const texts: Record<string, string> =
                resources[locale].translation.mcp.tools;
            assert.ok(texts[one.name], `${locale}: mcp.tools.${one.name}`);
        }
    }
    const [find, add] = result.tools;
    assert.equal(find.annotations.readOnlyHint, true);
    assert.equal(add.annotations.readOnlyHint, false);
    // What has a default is not asked of who calls.
    assert.deepEqual(find.inputSchema.required ?? [], []);
    assert.deepEqual(add.inputSchema.required, ['name']);
    await none.destroy();
});

test('mcp: a tool runs, and one that fails says what to do', async t => {
    // What fails is also logged, where the errors go.
    t.mock.method(console, 'error', () => {});
    const mcp = fakes();
    const call = (id: number, name: string, input: object) =>
        mcp.receive(ask(id, 'tools/call', { name, arguments: input }));

    assert.deepEqual(
        told(await call(1, 'double', { n: 21 })),
        { text: '42', isError: false }
    );
    const missing = told(await call(2, 'gone', {}));
    assert.ok(missing.isError);
    assert.match(missing.text, /^notFound: .*find_items/);
    const wrong = told(await call(3, 'double', { n: 'x' }));
    assert.ok(wrong.isError);
    assert.match(wrong.text, /^invalid: /);

    const none = await call(4, 'erase', {});
    assert.equal(none?.error?.code, -32602);
    assert.equal((await mcp.receive(ask(5, 'items/erase')))?.error?.code,
        -32601);
    assert.equal((await mcp.receive({ id: 6 }))?.error?.code, -32600);
});

test('mcp: a cancelled call stops, and is not answered', async () => {
    const mcp = fakes();
    const running = mcp.receive(
        ask(7, 'tools/call', { name: 'slow', arguments: {} })
    );
    await mcp.receive({
        jsonrpc: '2.0', method: 'notifications/cancelled',
        params: { requestId: 7 }
    });
    assert.equal(await running, null);
});

test('mcp: a way to start, with what it was told', async () => {
    const mcp = fakes();
    const { result: listed } = await mcp.receive(ask(1, 'prompts/list')) as {
        result: { prompts: { name: string; arguments: object[] }[] };
    };
    const [{ name, arguments: needs }] = listed.prompts;
    assert.equal(needs.length, 1);

    const { result: got } = await mcp.receive(ask(2, 'prompts/get', {
        name, arguments: { text: 'Call Sam on Friday' }
    })) as { result: {
        messages: { role: string; content: { text: string } }[];
    }; };
    assert.equal(got.messages[0].role, 'user');
    assert.ok(got.messages[0].content.text.includes('Call Sam on Friday'));
    assert.equal(
        (await mcp.receive(ask(3, 'prompts/get', { name })))?.error?.code,
        -32602
    );
});

test('mcp over stdio: one answer per line, and nothing else', async t => {
    t.mock.method(console, 'error', () => {});
    const input = new PassThrough();
    const output = new PassThrough();
    const serving = serveStdio(fakes(), input, output);
    input.end([
        JSON.stringify(hello),
        '{"jsonrpc":"2.0","method":"notifications/initialized"}',
        'not json',
        '',
        JSON.stringify(ask(2, 'tools/call', {
            name: 'double', arguments: { n: 4 }
        }))
    ].join('\n'));
    await serving;
    output.end();
    const replies = (await text(output)).trim().split('\n')
        .map(line => JSON.parse(line) as Reply);
    assert.deepEqual(
        replies.map(reply => reply.id).sort(), [1, 2, null].sort()
    );
    assert.equal(replies.find(reply => reply.id === null)?.error?.code,
        -32700);
    assert.equal(told(replies.find(reply => reply.id === 2)!).text, '8');
});

test('mcp over http: a POST per message, from this computer only',
    async t => {
        // What it refuses, it also logs.
        t.mock.method(console, 'warn', () => {});
        const server = http.createServer(makeMcpHttp(fakes()));
        const port = await listen(server, 0);
        const url = `http://127.0.0.1:${port}`;
        const post = (body: object, headers: Record<string, string> = {}) =>
            fetch(`${url}/mcp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify(body)
            });
        try {
            const first = await post(hello);
            assert.equal(first.status, 200);
            assert.ok(first.headers.get('mcp-session-id'));
            assert.equal((await first.json()).result.serverInfo.name,
                '{{PROJECT_SLUG}}');

            const noted = await post({
                jsonrpc: '2.0', method: 'notifications/initialized'
            });
            assert.equal(noted.status, 202);

            const called = await post(ask(2, 'tools/call', {
                name: 'double', arguments: { n: 5 }
            }), { 'MCP-Protocol-Version': '2025-06-18' });
            assert.equal(told(await called.json()).text, '10');

            // A page of another site, open in the browser here.
            const page = await post(hello, { Origin: 'https://evil.example' });
            assert.equal(page.status, 403);
            const local = await post(hello, {
                Origin: 'http://localhost:{{WEB_PORT}}'
            });
            assert.equal(local.status, 200);
            // A domain of someone else that points here. fetch() does
            // not let the Host be another.
            const rebound = await new Promise(done => http.request(
                `${url}/mcp`,
                { method: 'POST', headers: { Host: 'evil.example' } },
                response => done(response.statusCode)
            ).end());
            assert.equal(rebound, 403);
            const old = await post(hello, { 'MCP-Protocol-Version': '1999' });
            assert.equal(old.status, 400);

            const stream = await fetch(`${url}/mcp`);
            assert.equal(stream.status, 405);
            assert.equal(stream.headers.get('allow'), 'POST');
            assert.ok(await isMcpUp(port));
        } finally {
            server.close();
            server.closeAllConnections();
        }
        // Nobody there is an answer too.
        assert.ok(!await isMcpUp(port));
    });

test('the tools of items: add, find, change', async t => {
    t.mock.method(console, 'error', () => {});
    const db = await openDatabase(DATABASE);
    t.after(() => db.destroy());
    await db('items').delete();
    const tools = makeTools(db);
    const run = (name: string, input: object) => tools
        .find(one => one.name === name)!
        .run(input, new AbortController().signal);

    const added = await run('add_item', { name: ' Call Sam ' }) as {
        id: string; name: string; status: string;
    };
    assert.equal(added.name, 'Call Sam');
    assert.equal(added.status, 'todo');

    const changed = await run('change_item', {
        id: added.id, status: 'doing', due_on: '2026-12-31'
    });
    assert.deepEqual(changed, {
        ...changed as object, name: 'Call Sam', status: 'doing',
        due_on: '2026-12-31'
    });
    const found = await run('find_items', { search: 'sam' }) as {
        total: number; counts: object;
    };
    assert.equal(found.total, 1);
    assert.deepEqual(found.counts, { todo: 0, doing: 1, done: 0 });

    // As the AI app gets it: why, and what to do next.
    const { text: why, isError } = told(await makeMcp(tools).receive(
        ask(1, 'tools/call', {
            name: 'change_item',
            arguments: { id: crypto.randomUUID(), status: 'done' }
        })
    ));
    assert.ok(isError);
    assert.match(why, /^notFound: .*find_items/);
});

test('{{PROJECT_SLUG}} mcp: starts with no database, and prints only '
    + 'the protocol', async () => {
    // Port 1 never answers: the server is up all the same.
    const child = spawn(process.execPath, [
        '--import', 'tsx', 'cli.ts', 'mcp',
        '--db', 'postgres://127.0.0.1:1/none'
    ], { cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'] });
    child.stdin.end([
        hello, ask(2, 'tools/list'),
        ask(3, 'tools/call', { name: 'find_items', arguments: {} })
    ].map(message => JSON.stringify(message)).join('\n'));
    const [out, code] = await Promise.all([
        text(child.stdout),
        new Promise(done => child.on('close', done))
    ]);
    assert.equal(code, 0);
    const replies = out.trim().split('\n')
        .map(line => JSON.parse(line) as Reply);
    assert.deepEqual(replies.map(reply => reply.id).sort(), [1, 2, 3]);
    assert.ok(replies.every(reply => reply.jsonrpc === '2.0'));
    const failed = told(replies.find(reply => reply.id === 3)!);
    assert.ok(failed.isError);
    assert.match(failed.text, /PostgreSQL is not answering/);
});
