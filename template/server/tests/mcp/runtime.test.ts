import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { explain } from '#apps/mcp/runtime/errors.js';
import { listen, makeHttpServer } from '#apps/mcp/runtime/http.js';
import { makeServer } from '#apps/mcp/runtime/server.js';
import { bearerOf, isSameToken } from '#apps/mcp/runtime/token.js';
import { tool, type Tool } from '#apps/mcp/runtime/tool.js';

async function using(t: TestContext, one: Tool): Promise<Client> {
    const { fetch: serve } = createMcpHandler(() => makeServer({
        name: 'test', version: '1', guide: '', explain, tools: [one]
    }));
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(
        new URL('http://test.local/mcp'),
        { fetch: (url, init) => serve(new Request(url, init)) }
    ));
    t.after(() => client.close());
    return client;
}

test('tool: an input that changes type on the way is read once', async t => {
    const client = await using(t, tool({
        name: 'measure', about: 'Measures', changes: false,
        input: z.object({
            text: z.string().transform(text => text.length),
            times: z.number().default(2)
        }),
        output: z.object({ size: z.number() }),
        run: async ({ text, times }) => ({ size: text * times })
    }));
    const { structuredContent } = await client.callTool({
        name: 'measure', arguments: { text: 'abc' }
    });
    assert.deepEqual(structuredContent, { size: 6 });
});

test('tool: an answer out of its shape says in the log which field',
    async t => {
        const lines: string[] = [];
        t.mock.method(console, 'error', (line: string) => lines.push(line));
        const answer: unknown = JSON.parse('{ "size": "big" }');
        const client = await using(t, {
            name: 'measure', about: 'Measures', changes: false,
            input: z.object({}), output: z.object({ size: z.number() }),
            run: async () => answer
        });
        const { isError, content } = await client.callTool({
            name: 'measure', arguments: {}
        });
        assert.equal(isError, true);
        assert.match(JSON.stringify(content), /internal: /);
        assert.match(lines.join('\n'), /outside its output shape/);
        assert.match(lines.join('\n'), /at size/);
    });

test('log: each call says how it ended, and nothing it was given',
    async t => {
        const lines: string[] = [];
        for (const level of ['log', 'warn', 'error'] as const) {
            t.mock.method(console, level, (line: string) => lines.push(line));
        }
        const client = await using(t, tool({
            name: 'measure', about: 'Measures', changes: false,
            input: z.object({ text: z.string().max(10) }),
            run: async ({ text }) => {
                if (text === 'broken') {
                    throw new Error('the disk is full');
                }
                return 'fine';
            }
        }));
        const call = (name: string, text: string) =>
            client.callTool({ name, arguments: { text } }).catch(() => {});
        await call('measure', 'mine');
        await call('measure', 'broken');
        await call('measure', 'much too long');
        await call('nothing', 'mine');
        await client.listTools();

        const all = lines.join('\n');
        assert.match(all, /\{info\} r=\w{8} \{mcp\} tools\/call measure : ok/);
        assert.match(all, /\{mcp\} tools\/list : ok \d+ms/);
        assert.equal(all.match(/tools\/call measure : failed/g)?.length, 2);
        assert.match(all, /measure : failed \d+ms Input validation.* text: /);
        assert.match(all, /tools\/call nothing : (failed|refused)/);
        assert.doesNotMatch(all, /mine|much too long/);

        const [cause = '', end = ''] = lines.filter(line =>
            /measure (: )?failed/.test(line));
        assert.match(cause, /measure failed.*the disk is full/s);
        const idOf = (line: string) => / r=(\w+) /.exec(line)?.[1];
        assert.ok(idOf(cause));
        assert.equal(idOf(cause), idOf(end));
    });

test('token: one way to read the header', () => {
    for (const header of ['Bearer abc', 'bearer abc', 'Bearer  abc ']) {
        assert.equal(bearerOf(header), 'abc', header);
    }
    for (const header of [undefined, null, '', 'Basic abc', 'Bearer a b']) {
        assert.equal(bearerOf(header), '', String(header));
    }
    assert.ok(isSameToken('abc', 'abc'));
    assert.ok(!isSameToken('', 'abc'));
});

test('listen: a port that is taken or wrong names the variable', async t => {
    const make = () => makeHttpServer(
        () => new Promise(() => {}),
        { name: 'test', hosts: [], origins: [], maxBodyBytes: 1024 }
    );
    const first = make();
    const port = await listen(first, '127.0.0.1', 0);
    t.after(() => first.close());
    await assert.rejects(
        listen(make(), '127.0.0.1', port, 'X_PORT'), /in use.*X_PORT/
    );
    await assert.rejects(
        listen(make(), '127.0.0.1', NaN, 'X_PORT'), /X_PORT is not a port/
    );
});
