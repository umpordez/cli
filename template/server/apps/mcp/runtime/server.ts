import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { prettifyError, z } from 'zod';
import logger, { withLogId, type Logger } from '#core/logger.js';
import { callName, oneLine } from './call-name.js';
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

export interface Parts {
    name: string;
    version: string;
    guide: string;
    tools: Tool[];
    resources?: Resource[];
    prompts?: Prompt[];
    explain(err: unknown): string;
    log?: Logger;
}

export function onlyReads(parts: Parts): Parts {
    return { ...parts, tools: parts.tools.filter(({ changes }) => !changes) };
}

const LOGGED = [
    'initialize', 'server/discover', 'ping',
    'tools/list', 'tools/call',
    'resources/list', 'resources/templates/list', 'resources/read',
    'prompts/list', 'prompts/get'
];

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
    { explain, log = logger }: Pick<Parts, 'explain' | 'log'>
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

function wrongInput(content: unknown): string {
    const [why = ''] = /Input validation error: [^"\\]+/
        .exec(JSON.stringify(content) ?? '') ?? [];
    return why && ` ${oneLine(why)}`;
}

function logCalls({ server }: McpServer, log: Logger): void {
    for (const method of LOGGED) {
        server.use(method, (request, ctx, next) => withLogId(async () => {
            const call = `{mcp} ${callName(request)}`;
            const started = Date.now();
            const took = () => `${Date.now() - started}ms`;
            try {
                const result = await next(request, ctx);
                if (result.isError) {
                    log.warn(`${call} : failed ${took()}`
                        + wrongInput(result.content));
                } else {
                    log.info(`${call} : ok ${took()}`);
                }
                return result;
            } catch (err) {
                const why = oneLine(err instanceof Error
                    ? err.message
                    : String(err));
                log.warn(`${call} : refused ${took()} ${why}`);
                throw err;
            }
        }));
    }
}

export function makeServer(parts: Parts): McpServer {
    const { name, version, guide } = parts;
    const server = new McpServer(
        { name, version }, { instructions: guide }
    );
    logCalls(server, parts.log ?? logger);
    for (const tool of parts.tools) {
        addTool(server, tool, parts);
    }
    for (const resource of parts.resources ?? []) {
        addResource(server, resource);
    }
    for (const prompt of parts.prompts ?? []) {
        addPrompt(server, prompt);
    }
    return server;
}
