import assert from 'node:assert/strict';
import http from 'node:http';
import { test, type TestContext } from 'node:test';
import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createMcpHandler } from '@modelcontextprotocol/server';
import knex from 'knex';
import { z } from 'zod';
import { openDatabase } from '#core/db.js';
import { HttpError } from '#core/errors.js';
import { makeMcp, makeMcpHttp } from '#apps/mcp/app.js';
import { isMcpUp } from '#apps/mcp/health.js';
import { listen } from '#apps/mcp/runtime/http.js';
import { tool, type Tool } from '#apps/mcp/runtime/tool.js';
import { VERSION } from '#core/package.js';
import dirname from '#core/dirname.js';
import { makeTools } from '#apps/mcp/tools.js';
import { LOCALES, resources } from '../web/src/i18n/locales/index.js';

const DATABASE = `${process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/{{DB_NAME}}_test'}_mcp`;

const double = tool({
    name: 'double', about: 'Doubles', changes: false,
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
    name: 'slow', about: 'Waits', changes: false,
    input: z.object({}),
    run: (_input, signal) => new Promise((_done, stop) => {
        signal.addEventListener('abort', () => stop(signal.reason));
    })
});

const broken = tool({
    name: 'broken', about: 'Breaks', changes: false,
    input: z.object({}),
    run: async () => {
        throw new Error('column "secret" does not exist');
    }
});

const FAKES = [double, gone, slow, broken];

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

const clientOf = (mode: 'auto' | 'legacy'): Client => new Client(
    { name: 'test', version: '1' }, { versionNegotiation: { mode } }
);

async function using(t: TestContext, tools: Tool[] = FAKES): Promise<Client> {
    const { fetch: serve } = createMcpHandler(() => makeMcp(tools));
    const client = clientOf('auto');
    await client.connect(new StreamableHTTPClientTransport(
        new URL('http://test.local/mcp'),
        { fetch: (url, init) => serve(new Request(url, init)) }
    ));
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
    const { text: inside } = await call('broken', {});
    assert.match(inside, /^internal: /);
    assert.doesNotMatch(inside, /secret/);
    const wrong = await call('double', { n: 'x' });
    assert.ok(wrong.isError);
    assert.match(wrong.text, /Invalid arguments for tool double/);
    await assert.rejects(call('erase', {}), /erase not found/);
});

test('mcp: a cancelled call stops', async t => {
    t.mock.method(console, 'error', () => {});
    const client = await using(t);
    const stop = new AbortController();
    const running = client.callTool(
        { name: 'slow', arguments: {} }, { signal: stop.signal }
    );
    stop.abort();
    await assert.rejects(running);
    assert.ok((await client.listTools()).tools.length);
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
    await assert.rejects(client.getPrompt({ name }), /Invalid arguments/);
});

async function answered(response: Response) {
    const text = await response.text();
    return JSON.parse(/^data: (.+)$/m.exec(text)?.[1] ?? text);
}

test('mcp over http: a POST per message, from this computer only',
    async t => {
        t.mock.method(console, 'warn', () => {});
        t.mock.method(console, 'log', () => {});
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
            assert.equal((await answered(first)).result.serverInfo.name,
                '{{PROJECT_SLUG}}');

            const noted = await post({
                jsonrpc: '2.0', method: 'notifications/initialized'
            });
            assert.equal(noted.status, 202);

            const called = await post(ask(2, 'tools/call', {
                name: 'double', arguments: { n: 5 }
            }), { 'MCP-Protocol-Version': '2025-06-18' });
            assert.equal(told((await answered(called)).result).text, '10');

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
    function run(name: string, input: object) {
        const tool = tools.find(one => one.name === name);
        assert.ok(tool, name);
        return tool.run(
            tool.input.parse(input), new AbortController().signal
        );
    }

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

for (const mode of ['auto', 'legacy'] as const) {
    test(`{{PROJECT_SLUG}} mcp: starts with no database (${mode})`, async t => {
        const client = clientOf(mode);
        t.after(() => client.close());
        await client.connect(new StdioClientTransport({
            command: process.execPath,
            args: [
                '--import', 'tsx', 'cli.ts', 'mcp',
                '--db', 'postgres://127.0.0.1:1/none'
            ],
            cwd: dirname,
            stderr: 'ignore'
        }));
        assert.ok((await client.listTools()).tools.length);
        const failed = told(await client.callTool({
            name: 'find_items', arguments: {}
        }));
        assert.ok(failed.isError);
        assert.match(failed.text, /PostgreSQL is not answering/);
    });
}
