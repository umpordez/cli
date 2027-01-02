import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { prettifyError, z } from 'zod';
import logger, { type Logger } from '#core/logger.js';
import { logCalls } from './call-log.js';
import type { Tool } from './tool.js';

export interface Resource {
    uri: string;
    name: string;
    about: string;
    mimeType: string;
    read(): Promise<string>;
}

export interface Prompt {
    name: string;
    about: string;
    args: Record<string, string>;
    text(given: Record<string, string>): string;
}

export interface McpDefinition {
    name: string;
    version: string;
    guide: string;
    tools: Tool[];
    resources?: Resource[];
    prompts?: Prompt[];
    explain(err: unknown): string;
    log?: Logger;
}

export function onlyReads(definition: McpDefinition): McpDefinition {
    const tools = definition.tools.filter(({ changes }) => !changes);
    return { ...definition, tools };
}

const structured = z.record(z.string(), z.json());

function textResult(text: string, isError = false): CallToolResult {
    return { content: [{ type: 'text', text }], isError };
}

function resultOf(tool: Tool, result: unknown): CallToolResult {
    if (!tool.output) {
        return textResult(
            typeof result === 'string' ? result : JSON.stringify(result)
        );
    }
    const answer = tool.output.safeParse(result);
    const shaped = answer.success ? structured.safeParse(answer.data) : answer;
    if (!shaped.success) {
        throw new Error(`${tool.name} answered outside its output shape:\n`
            + prettifyError(shaped.error));
    }
    return {
        ...textResult(JSON.stringify(shaped.data)),
        structuredContent: shaped.data
    };
}

function addTool(
    server: McpServer, tool: Tool,
    { explain, log = logger }: Pick<McpDefinition, 'explain' | 'log'>
): void {
    server.registerTool(tool.name, {
        description: tool.about,
        inputSchema: tool.input as z.ZodType<object>,
        ...tool.output && { outputSchema: tool.output },
        annotations: { readOnlyHint: !tool.changes }
    }, async (input: unknown, { mcpReq: { signal } }) => {
        try {
            return resultOf(tool, await tool.run(input, signal));
        } catch (err) {
            log.error(`{mcp} ${tool.name} failed`, err);
            return textResult(explain(err), true);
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

function addPrompt(server: McpServer, prompt: Prompt): void {
    const { name, about, args } = prompt;
    server.registerPrompt(name, {
        description: about,
        argsSchema: z.object(Object.fromEntries(Object.entries(args).map(
            ([argument, what]) => [argument, z.string().describe(what)]
        )))
    }, given => ({
        description: about,
        messages: [{
            role: 'user',
            content: { type: 'text', text: prompt.text(given) }
        }]
    }));
}

export function makeServer(definition: McpDefinition): McpServer {
    const { name, version, guide } = definition;
    const server = new McpServer(
        { name, version }, { instructions: guide }
    );
    logCalls(server, definition.log ?? logger);
    for (const tool of definition.tools) {
        addTool(server, tool, definition);
    }
    for (const resource of definition.resources ?? []) {
        addResource(server, resource);
    }
    for (const prompt of definition.prompts ?? []) {
        addPrompt(server, prompt);
    }
    return server;
}
