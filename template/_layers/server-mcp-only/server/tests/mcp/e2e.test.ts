import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readConfig } from '#apps/mcp/config.js';
import { listen, makeHttpServer } from '#apps/mcp/runtime/http.js';
import { defineMcp, NAME } from '#apps/mcp/registry.js';
import { VERSION } from '#core/package.js';
import dirname from '#core/dirname.js';
import { makeServer } from '#apps/mcp/runtime/server.js';

const TOKEN = 'a-token-of-the-test-that-is-long-enough';

const ERAS = [
    { mode: 'auto', era: 'modern' }, { mode: 'legacy', era: 'legacy' }
] as const;

const clientOf = (mode: 'auto' | 'legacy'): Client => new Client(
    { name: 'e2e', version: '1' }, { versionNegotiation: { mode } }
);

function notesDir(t: TestContext): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-notes-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'plan.txt'), 'Plan for March\nship it');
    return dir;
}

function textOf(result: Record<string, unknown>): string {
    const [first] = result.content as { type: string; text: string }[];
    return first?.text ?? '';
}

async function usesEverything(client: Client): Promise<void> {
    assert.deepEqual(
        client.getServerVersion(), { name: NAME, version: VERSION }
    );
    assert.deepEqual(
        Object.keys(client.getServerCapabilities() ?? {}).sort(),
        ['prompts', 'resources', 'tools']
    );
    assert.match(client.getInstructions() ?? '', /find_notes/);

    const { tools } = await client.listTools();
    const names = tools.map(tool => tool.name);
    for (const name of ['count_words', 'find_notes', 'read_note']) {
        assert.ok(names.includes(name), name);
    }
    for (const tool of tools) {
        assert.equal(tool.inputSchema.type, 'object', tool.name);
        assert.equal(tool.outputSchema?.type, 'object', tool.name);
        assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
        assert.ok((tool.description ?? '').length > 40, tool.name);
    }

    const counted = await client.callTool({
        name: 'count_words', arguments: { text: 'one two three' }
    });
    assert.ok(!counted.isError);
    assert.deepEqual(counted.structuredContent, {
        words: 3, characters: 13, lines: 1, minutes: 0.1
    });
    assert.deepEqual(
        JSON.parse(textOf(counted)), counted.structuredContent
    );

    const found = await client.callTool({
        name: 'find_notes', arguments: { search: 'march' }
    });
    assert.deepEqual(found.structuredContent, {
        notes: [{ id: 'plan', title: 'Plan for March', bytes: 22 }],
        total: 1, page: 1, total_pages: 1
    });

    const missing = await client.callTool({
        name: 'read_note', arguments: { id: 'gone' }
    });
    assert.equal(missing.isError, true);
    assert.match(textOf(missing), /^notFound: .*find_notes/);
    assert.doesNotMatch(textOf(missing), /\n\s+at /);

    const wrong = await client.callTool({
        name: 'count_words', arguments: { text: 7 }
    });
    assert.equal(wrong.isError, true);
    assert.match(textOf(wrong), /Invalid arguments for tool count_words/);
    assert.match(textOf(wrong), /text/);

    const { resources } = await client.listResources();
    assert.deepEqual(resources.map(one => one.uri), ['notes://index']);
    const { contents } = await client.readResource({ uri: 'notes://index' });
    assert.deepEqual(
        JSON.parse((contents[0] as { text: string }).text),
        [{ id: 'plan', title: 'Plan for March', bytes: 22 }]
    );

    const { prompts } = await client.listPrompts();
    assert.deepEqual(prompts.map(one => one.name), ['summarize_note']);
    const prompt = await client.getPrompt({
        name: 'summarize_note', arguments: { id: 'plan' }
    });
    assert.match(
        (prompt.messages[0]?.content as { text: string }).text,
        /"plan" with read_note/
    );
}

for (const { mode, era } of ERAS) {
    test(`a ${era} client uses everything over stdio`,
        async t => {
            const transport = new StdioClientTransport({
                command: process.execPath,
                args: ['--import', 'tsx', 'apps/mcp/app.ts'],
                cwd: dirname,
                env: {
                    PATH: process.env.PATH ?? '',
                    {{ENV_PREFIX}}_MCP_NOTES_DIR: notesDir(t)
                },
                stderr: 'ignore'
            });
            const client = clientOf(mode);
            await client.connect(transport);
            t.after(() => client.close());
            assert.equal(client.getProtocolEra(), era);
            await usesEverything(client);
        });

    test(`a ${era} client uses everything over HTTP`,
        async t => {
            t.mock.method(console, 'error', () => {});
            t.mock.method(console, 'warn', () => {});
            const config = readConfig({
                {{ENV_PREFIX}}_MCP_NOTES_DIR: notesDir(t),
                {{ENV_PREFIX}}_MCP_TOKEN: TOKEN
            });
            const definition = defineMcp(config);
            const server = makeHttpServer(
                () => makeServer(definition), config.access
            );
            const port = await listen(server, '127.0.0.1', 0);
            t.after(() => {
                server.close();
                server.closeAllConnections();
            });
            const transport = new StreamableHTTPClientTransport(
                new URL(`http://127.0.0.1:${port}/mcp`),
                { requestInit: {
                    headers: { Authorization: `Bearer ${TOKEN}` }
                } }
            );
            const client = clientOf(mode);
            await client.connect(transport);
            t.after(() => client.close());
            assert.equal(client.getProtocolEra(), era);
            await usesEverything(client);
        });
}
