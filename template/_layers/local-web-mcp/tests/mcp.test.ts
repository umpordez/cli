import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { text } from 'node:stream/consumers';
import { test, type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import knex from 'knex';
import { z } from 'zod';
import { openDatabase } from '../server/db.js';
import { HttpError } from '../server/errors.js';
import { makeMcp, makeMcpHttp } from '../server/mcp/app.js';
import { isMcpUp } from '../server/mcp/http.js';
import { listen } from '../server/mcp/runtime/http.js';
import { tool, type Tool } from '../server/mcp/runtime/tool.js';
import { ROOT, VERSION } from '../server/root.js';
import { makeTools } from '../server/tools.js';
import { LOCALES, resources } from '../web/src/i18n/locales/index.js';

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

const slow = tool({
    name: 'slow', about: 'Waits',
    input: z.object({}),
    run: (_input, signal) => new Promise((_done, stop) => {
        signal.addEventListener('abort', () => stop(signal.reason));
    })
});

const FAKES = [double, gone, slow];

const ask = (id: number, method: string, params?: object) =>
    ({ jsonrpc: '2.0', id, method, params });

const hello = ask(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {},
    clientInfo: { name: 'test', version: '1' }
});

interface Told {
    text: string;
    isError: boolean;
}

function told(result: unknown): Told {
    const { content: [{ text }], isError = false } = result as {
        content: { text: string }[]; isError?: boolean;
    };
    return { text, isError };
}

async function using(t: TestContext, tools: Tool[] = FAKES): Promise<Client> {
    const [mine, theirs] = InMemoryTransport.createLinkedPair();
    const server = makeMcp(tools);
    await server.connect(theirs);
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(mine);
    t.after(() => client.close());
    return client;
}

test('mcp: says who it is, and what it has', async t => {
    const client = await using(t);
    assert.deepEqual(
        client.getServerVersion(),
        { name: '{{PROJECT_SLUG}}', version: VERSION }
    );
    assert.deepEqual(
        Object.keys(client.getServerCapabilities() ?? {}).sort(),
        ['prompts', 'tools']
    );
    assert.match(client.getInstructions() ?? '', /find_items/);
    assert.deepEqual(await client.ping(), {});
});

test('mcp: every tool of the app is listed, with what it takes', async t => {
    const none = knex({ client: 'pg', connection: { database: 'none' } });
    t.after(() => none.destroy());
    const tools = makeTools(none);
    const listed = (await (await using(t, tools)).listTools()).tools;
    assert.deepEqual(
        listed.map(({ name }) => name), tools.map(({ name }) => name)
    );
    for (const one of listed) {
        assert.equal(one.inputSchema.type, 'object', one.name);
        assert.ok(one.inputSchema.properties, one.name);
        assert.ok((one.description ?? '').length > 40, one.name);
        for (const locale of LOCALES) {
            const texts: Record<string, string> =
                resources[locale].translation.mcp.tools;
            assert.ok(texts[one.name], `${locale}: mcp.tools.${one.name}`);
        }
    }
    const [find, add] = listed;
    assert.equal(find.annotations?.readOnlyHint, true);
    assert.equal(add.annotations?.readOnlyHint, false);
    assert.deepEqual(find.inputSchema.required ?? [], []);
    assert.deepEqual(add.inputSchema.required, ['name']);
});

test('mcp: a tool runs, and one that fails says what to do', async t => {
    t.mock.method(console, 'error', () => {});
    const client = await using(t);
    const call = async (name: string, input: object) =>
        told(await client.callTool({ name, arguments: input }));

    assert.deepEqual(
        await call('double', { n: 21 }), { text: '42', isError: false }
    );
    const missing = await call('gone', {});
    assert.ok(missing.isError);
    assert.match(missing.text, /^notFound: .*find_items/);
    const wrong = await call('double', { n: 'x' });
    assert.ok(wrong.isError);
    assert.match(wrong.text, /Invalid arguments for tool double/);
    const none = await call('erase', {});
    assert.ok(none.isError);
    assert.match(none.text, /erase not found/);
});

test('mcp: a cancelled call stops', async t => {
    t.mock.method(console, 'error', () => {});
    const client = await using(t);
    const stop = new AbortController();
    const running = client.callTool(
        { name: 'slow', arguments: {} }, undefined, { signal: stop.signal }
    );
    stop.abort();
    await assert.rejects(running);
    assert.deepEqual(await client.ping(), {});
});

test('mcp: a way to start, with what it was told', async t => {
    const client = await using(t);
    const [{ name, arguments: needs = [] }] =
        (await client.listPrompts()).prompts;
    assert.equal(needs.length, 1);

    const got = await client.getPrompt({
        name, arguments: { text: 'Call Sam on Friday' }
    });
    assert.equal(got.messages[0].role, 'user');
    assert.ok((got.messages[0].content as { text: string }).text
        .includes('Call Sam on Friday'));
    await assert.rejects(client.getPrompt({ name }), /-32602/);
});

test('mcp over http: a POST per message, from this computer only',
    async t => {
        t.mock.method(console, 'warn', () => {});
        const server = makeMcpHttp(FAKES);
        const port = await listen(server, '127.0.0.1', 0);
        const url = `http://127.0.0.1:${port}`;
        const post = (body: object, headers: Record<string, string> = {}) =>
            fetch(`${url}/mcp`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json, text/event-stream',
                    ...headers
                },
                body: JSON.stringify(body)
            });
        try {
            const first = await post(hello);
            assert.equal(first.status, 200);
            assert.equal((await first.json()).result.serverInfo.name,
                '{{PROJECT_SLUG}}');

            const noted = await post({
                jsonrpc: '2.0', method: 'notifications/initialized'
            });
            assert.equal(noted.status, 202);

            const called = await post(ask(2, 'tools/call', {
                name: 'double', arguments: { n: 5 }
            }), { 'MCP-Protocol-Version': '2025-06-18' });
            assert.equal(told((await called.json()).result).text, '10');

            const page = await post(hello, { Origin: 'https://evil.example' });
            assert.equal(page.status, 403);
            const local = await post(hello, {
                Origin: 'http://localhost:{{WEB_PORT}}'
            });
            assert.equal(local.status, 200);
            assert.equal(
                local.headers.get('access-control-allow-origin'), null
            );
            const rebound = await new Promise(done => http.request(
                `${url}/mcp`,
                { method: 'POST', headers: { Host: 'evil.example' } },
                response => done(response.statusCode)
            ).end());
            assert.equal(rebound, 403);
            const old = await post(
                ask(3, 'ping'), { 'MCP-Protocol-Version': '1999' }
            );
            assert.equal(old.status, 400);

            const stream = await fetch(`${url}/mcp`);
            assert.equal(stream.status, 405);
            assert.equal(stream.headers.get('allow'), 'POST');
            assert.ok(await isMcpUp(port));
        } finally {
            server.close();
            server.closeAllConnections();
        }
        assert.ok(!await isMcpUp(port));
    });

test('the tools of items: add, find, change', async t => {
    t.mock.method(console, 'error', () => {});
    const db = await openDatabase(DATABASE);
    t.after(() => db.destroy());
    await db('items').delete();
    const tools = makeTools(db);
    const run = (name: string, input: object) => {
        const tool = tools.find(one => one.name === name);
        assert.ok(tool, name);
        return tool.run(input, new AbortController().signal);
    };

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

    const { text: why, isError } = told(await (await using(t, tools)).callTool({
        name: 'change_item',
        arguments: { id: crypto.randomUUID(), status: 'done' }
    }));
    assert.ok(isError);
    assert.match(why, /^notFound: .*find_items/);
});

test('{{PROJECT_SLUG}} mcp: starts with no database, and prints only '
    + 'the protocol', async () => {
    const child = spawn(process.execPath, [
        '--import', 'tsx', 'cli.ts', 'mcp',
        '--db', 'postgres://127.0.0.1:1/none'
    ], { cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'] });
    child.stdin.end([
        hello, ask(2, 'tools/list'),
        ask(3, 'tools/call', { name: 'find_items', arguments: {} })
    ].map(message => `${JSON.stringify(message)}\n`).join(''));
    const [out, code] = await Promise.all([
        text(child.stdout),
        new Promise(done => child.on('close', done))
    ]);
    assert.equal(code, 0);
    const replies = out.trim().split('\n').map(line => JSON.parse(line) as {
        jsonrpc: string; id: number; result: unknown;
    });
    assert.deepEqual(replies.map(reply => reply.id).sort(), [1, 2, 3]);
    assert.ok(replies.every(reply => reply.jsonrpc === '2.0'));
    const failed = told(replies.find(reply => reply.id === 3)?.result);
    assert.ok(failed.isError);
    assert.match(failed.text, /PostgreSQL is not answering/);
});
