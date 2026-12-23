import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { consoleLog, type Log } from './request-log.js';
import type { Tool } from './tool.js';

export interface Resource {
    uri: string;
    name: string;
    about: string;
    mimeType: string;
    read(): Promise<string>;
}

export interface Starter {
    name: string;
    about: string;
    takes: Record<string, string>;
    text(given: Record<string, string>): string;
}

export interface Parts {
    name: string;
    version: string;
    guide: string;
    tools: Tool[];
    resources?: Resource[];
    starters?: Starter[];
    explain(err: unknown): string;
    log?: Log;
}

const structured = z.record(z.string(), z.json());

function says(text: string, isError = false): CallToolResult {
    return { content: [{ type: 'text', text }], isError };
}

function told(tool: Tool, result: unknown): CallToolResult {
    if (!tool.output) {
        return says(
            typeof result === 'string' ? result : JSON.stringify(result)
        );
    }
    const shaped = structured.safeParse(tool.output.safeParse(result).data);
    if (!shaped.success) {
        throw new Error(`${tool.name} answered outside its output shape`);
    }
    return {
        ...says(JSON.stringify(shaped.data)),
        structuredContent: shaped.data
    };
}

function addTool(
    server: McpServer, tool: Tool,
    { explain, log = consoleLog }: Pick<Parts, 'explain' | 'log'>
): void {
    server.registerTool(tool.name, {
        description: tool.about,
        inputSchema: tool.input as z.ZodType<object>,
        ...tool.output && { outputSchema: tool.output },
        annotations: { readOnlyHint: !tool.changes }
    }, async (input: unknown, { mcpReq: { signal } }) => {
        try {
            return told(tool, await tool.run(input, signal));
        } catch (err) {
            log.error(`[mcp] ${tool.name} failed`, err);
            return says(explain(err), true);
        }
    });
}

function addResource(server: McpServer, resource: Resource): void {
    const { uri, name, about, mimeType } = resource;
    server.registerResource(
        name, uri, { description: about, mimeType },
        async () => ({
            contents: [{ uri, mimeType, text: await resource.read() }]
        })
    );
}

function addStarter(server: McpServer, starter: Starter): void {
    const { name, about, takes } = starter;
    server.registerPrompt(name, {
        description: about,
        argsSchema: z.object(Object.fromEntries(Object.entries(takes).map(
            ([argument, what]) => [argument, z.string().describe(what)]
        )))
    }, given => ({
        description: about,
        messages: [{
            role: 'user',
            content: { type: 'text', text: starter.text(given) }
        }]
    }));
}

export function makeServer(parts: Parts): McpServer {
    const { name, version, guide } = parts;
    const server = new McpServer(
        { name, version }, { instructions: guide }
    );
    for (const tool of parts.tools) {
        addTool(server, tool, parts);
    }
    for (const resource of parts.resources ?? []) {
        addResource(server, resource);
    }
    for (const starter of parts.starters ?? []) {
        addStarter(server, starter);
    }
    return server;
}
