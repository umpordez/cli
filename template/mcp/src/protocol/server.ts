import { z, ZodError } from 'zod';
import { gives, takes, type Tool } from './tool.js';

export const VERSIONS = [
    '2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'
];

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const NO_METHOD = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL = -32603;
const NO_RESOURCE = -32002;

type Id = string | number;

export interface Reply {
    jsonrpc: '2.0';
    id: Id | null;
    result?: object;
    error?: { code: number; message: string };
}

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

export interface McpParts {
    name: string;
    version: string;
    guide: string;
    tools: Tool[];
    resources?: Resource[];
    starters?: Starter[];
    explain(err: unknown): string;
}

class RpcError extends Error {
    constructor(readonly code: number, message: string) {
        super(message);
    }
}

class Cancelled extends Error {}

const incoming = z.object({
    jsonrpc: z.literal('2.0'),
    id: z.union([z.string(), z.number()]).optional(),
    method: z.string().optional(),
    params: z.record(z.string(), z.unknown()).optional()
});

const hello = z.object({ protocolVersion: z.string() });
const call = z.object({
    name: z.string(),
    arguments: z.record(z.string(), z.unknown()).default({})
});
const pick = z.object({
    name: z.string(),
    arguments: z.record(z.string(), z.string()).default({})
});
const read = z.object({ uri: z.string() });
const cancelled = z.object({ requestId: z.union([z.string(), z.number()]) });
const structured = z.record(z.string(), z.unknown());

const fail = (id: Id | null, code: number, message: string): Reply =>
    ({ jsonrpc: '2.0', id, error: { code, message } });

export const parseError = (): Reply =>
    fail(null, PARSE_ERROR, 'This is not JSON');

function told(tool: Tool, result: unknown): object {
    if (!tool.output) {
        const text = typeof result === 'string'
            ? result
            : JSON.stringify(result);
        return { content: [{ type: 'text', text }], isError: false };
    }
    const shaped = structured.safeParse(tool.output.safeParse(result).data);
    if (!shaped.success) {
        throw new Error(`${tool.name} answered outside its output shape`);
    }
    const structuredContent = shaped.data;
    return {
        content: [{ type: 'text', text: JSON.stringify(structuredContent) }],
        structuredContent,
        isError: false
    };
}

export class Mcp {
    private readonly running = new Map<string, AbortController>();
    private turn: Promise<unknown> = Promise.resolve();

    constructor(private readonly has: McpParts) {}

    async receive(message: unknown, client = ''): Promise<Reply | null> {
        const parsed = incoming.safeParse(message);
        if (!parsed.success) {
            return fail(null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 message');
        }
        const { id, method, params = {} } = parsed.data;
        if (!method) {
            return null;
        }
        if (id === undefined) {
            this.note(method, params, client);
            return null;
        }
        try {
            const result = await this.answer(
                method, params, `${client}:${id}`
            );
            return { jsonrpc: '2.0', id, result };
        } catch (err) {
            if (err instanceof Cancelled) {
                return null;
            }
            if (err instanceof RpcError) {
                return fail(id, err.code, err.message);
            }
            if (err instanceof ZodError) {
                return fail(id, INVALID_PARAMS, `${method}: wrong params`);
            }
            console.error(`[mcp] ${method} failed`, err);
            return fail(id, INTERNAL, this.has.explain(err));
        }
    }

    private note(
        method: string, params: Record<string, unknown>, client: string
    ): void {
        if (method !== 'notifications/cancelled') {
            return;
        }
        const { success, data } = cancelled.safeParse(params);
        if (success) {
            this.running.get(`${client}:${data.requestId}`)?.abort();
        }
    }

    private capabilities(): object {
        const { resources = [], starters = [] } = this.has;
        return {
            tools: {},
            ...(resources.length > 0 && { resources: {} }),
            ...(starters.length > 0 && { prompts: {} })
        };
    }

    private async answer(
        method: string, params: Record<string, unknown>, key: string
    ): Promise<object> {
        const {
            name, version, guide, tools, resources = [], starters = []
        } = this.has;
        switch (method) {
            case 'initialize': {
                const { protocolVersion: asked } = hello.parse(params);
                return {
                    protocolVersion: VERSIONS.includes(asked)
                        ? asked
                        : VERSIONS[0],
                    capabilities: this.capabilities(),
                    serverInfo: { name, version },
                    instructions: guide
                };
            }
            case 'ping':
                return {};
            case 'tools/list':
                return {
                    tools: tools.map(tool => ({
                        name: tool.name,
                        description: tool.about,
                        inputSchema: takes(tool),
                        ...(tool.output && { outputSchema: gives(tool) }),
                        annotations: { readOnlyHint: !tool.changes }
                    }))
                };
            case 'tools/call':
                return this.call(call.parse(params), key);
            case 'resources/list':
                return {
                    resources: resources.map(one => ({
                        uri: one.uri,
                        name: one.name,
                        description: one.about,
                        mimeType: one.mimeType
                    }))
                };
            case 'resources/templates/list':
                return { resourceTemplates: [] };
            case 'resources/read': {
                const { uri } = read.parse(params);
                const resource = resources.find(one => one.uri === uri);
                if (!resource) {
                    throw new RpcError(NO_RESOURCE, `There is no "${uri}"`);
                }
                return {
                    contents: [{
                        uri,
                        mimeType: resource.mimeType,
                        text: await resource.read()
                    }]
                };
            }
            case 'prompts/list':
                return {
                    prompts: starters.map(starter => ({
                        name: starter.name,
                        description: starter.about,
                        arguments: Object.entries(starter.takes).map(
                            ([argument, description]) => ({
                                name: argument, description, required: true
                            })
                        )
                    }))
                };
            case 'prompts/get': {
                const { name: wanted, arguments: given } = pick.parse(params);
                const starter = starters.find(one => one.name === wanted);
                const missing = Object.keys(starter?.takes ?? {})
                    .find(argument => !given[argument]);
                if (!starter || missing) {
                    throw new RpcError(INVALID_PARAMS, starter
                        ? `"${wanted}" needs "${missing}"`
                        : `There is no prompt "${wanted}"`);
                }
                return {
                    description: starter.about,
                    messages: [{
                        role: 'user',
                        content: { type: 'text', text: starter.text(given) }
                    }]
                };
            }
            default:
                throw new RpcError(NO_METHOD, `There is no "${method}"`);
        }
    }

    private async call(
        { name, arguments: input }: z.infer<typeof call>, key: string
    ): Promise<object> {
        const tool = this.has.tools.find(one => one.name === name);
        if (!tool) {
            throw new RpcError(INVALID_PARAMS, `There is no tool "${name}"`);
        }
        const abort = new AbortController();
        this.running.set(key, abort);
        const run = async () => {
            abort.signal.throwIfAborted();
            return tool.run(input, abort.signal);
        };
        try {
            const result = await (tool.changes ? this.inTurn(run) : run());
            return told(tool, result);
        } catch (err) {
            if (abort.signal.aborted) {
                throw new Cancelled();
            }
            const text = this.has.explain(err);
            console.error(`[mcp] ${name}: ${text}`);
            return { content: [{ type: 'text', text }], isError: true };
        } finally {
            this.running.delete(key);
        }
    }

    private inTurn<T>(work: () => Promise<T>): Promise<T> {
        const mine = this.turn.then(work);
        this.turn = mine.catch(() => {});
        return mine;
    }
}
