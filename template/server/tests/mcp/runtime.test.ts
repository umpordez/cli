import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { explain } from '#mcp/runtime/errors.js';
import { listen, makeHttpServer } from '#mcp/runtime/http.js';
import { makeServer } from '#mcp/runtime/server.js';
import { bearerOf, isSameToken } from '#mcp/runtime/token.js';
import { tool, type Tool } from '#mcp/runtime/tool.js';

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
