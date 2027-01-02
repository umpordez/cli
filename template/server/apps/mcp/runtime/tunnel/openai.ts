import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import logger, { withLogId } from '#core/logger.js';
import { RequestLogger } from '#core/request-logger.js';
import { callName } from '../call-name.js';
import { makeServer, type McpDefinition } from '../server.js';
import { errorText } from './files.js';

const OPENAI_URL = 'https://api.openai.com';
const MAX_COMMANDS = 25;
const POLL_WAIT = 15_000;
const POLL_TIMEOUT = 60_000;
const MAX_CALL_TIME = 120_000;
const FIRST_WAIT = 1000;
const MAX_WAIT = 60_000;
const SHARD_HEADER = 'X-Tunnel-Shard-Token';
const REFUSED_STATUSES = [401, 403, 404];
const RETRY_STATUSES = [408, 429, 502, 503, 504];
const UNIT_IN_MS: Record<string, number> = {
    ns: 1e-6, us: 1e-3, ms: 1, s: 1000, m: 60_000, h: 3_600_000
};

const id = z.union([z.string(), z.number()]);

const command = z.object({
    request_id: z.string(),
    shard_token: z.string(),
    command_type: z.string(),
    channel: z.string().nullish(),
    response_timeout: z.string().nullish().catch(null),
    headers: z.record(z.string(), z.array(z.string())).nullish(),
    jsonrpc: z.looseObject({ id: id.optional() }).nullish()
});

const pollAnswer = z.object({ commands: z.array(z.unknown()) });
const tunnelInfo = z.object({ name: z.string() });

type Command = z.infer<typeof command>;

interface Answer {
    resp_type: string;
    resp_code: number;
    resp_json?: object;
    resp_headers?: Record<string, string[]>;
}

export interface OpenAiTunnel {
    tunnel: string;
    key: string;
    base?: string;
}

export class TunnelRefused extends Error {}

class PollFailed extends Error {
    constructor(readonly response: Response) {
        super(`OpenAI answered ${response.status}`);
    }
}

export function tunnelIn(text: string): string | undefined {
    return /\btunnel_(?:[a-z0-9]{4}_)?[a-z0-9]{32}\b/.exec(text)?.[0];
}

class TunnelLogger extends RequestLogger {
    constructor({ command_type: type, jsonrpc }: Command) {
        super(`{tunnel} ${callName(jsonrpc ?? {}, type)}`);
    }
}

export function limitOf(timeout: string | null | undefined): number {
    const [, amount, unit = ''] =
        /^(\d+)(ns|us|ms|s|m|h)$/.exec(timeout ?? '') ?? [];
    return amount === undefined
        ? MAX_CALL_TIME
        : Math.min(Number(amount) * (UNIT_IN_MS[unit] ?? 1), MAX_CALL_TIME);
}

function pauseAfter(tries: number, response: Response | null): number {
    const asked = Number(response?.headers.get('Retry-After')) * 1000 || 0;
    const wait = FIRST_WAIT * 2 ** Math.min(tries, 6);
    return Math.min(
        Math.max(asked, wait * (0.5 + Math.random() / 2)), MAX_WAIT
    );
}

function answerIn(text: string, asked: string | number): object | undefined {
    const parts = text.trimStart().startsWith('{')
        ? [text]
        : text.split(/\r?\n\r?\n/).map(event => event.split(/\r?\n/)
            .filter(line => line.startsWith('data:'))
            .map(line => line.slice(5)).join('\n'));
    return parts.filter(part => part.trim())
        .map(part => z.looseObject({ id: id.nullish() })
            .parse(JSON.parse(part)))
        .find(message => !('method' in message)
            && (message.id === asked || message.id === null
                || message.id === undefined));
}

const failedAnswer = (asked: string | number): Answer => ({
    resp_type: 'jsonrpc_response', resp_code: 502,
    resp_json: {
        jsonrpc: '2.0', id: asked,
        error: { code: -32603, message: 'It could not answer' }
    }
});

function requestFor(
    { jsonrpc, headers }: Command, signal: AbortSignal
): Request {
    const sent = new Headers({
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream'
    });
    for (const [name, values] of Object.entries(headers ?? {})) {
        if (/^mcp-/i.test(name)) {
            sent.set(name, values.join(', '));
        }
    }
    return new Request('http://127.0.0.1/mcp', {
        method: 'POST', headers: sent, signal,
        body: JSON.stringify(jsonrpc)
    });
}

class McpAnswers {
    private readonly mcpServer: ReturnType<typeof createMcpHandler>;

    constructor(definition: McpDefinition) {
        this.mcpServer = createMcpHandler(() => makeServer(definition));
    }

    async answerTo(
        one: Command, signal: AbortSignal
    ): Promise<Answer | null> {
        const { command_type: type, jsonrpc } = one;
        if (type === 'session_termination') {
            return {
                resp_type: 'session_termination_response', resp_code: 204
            };
        }
        if (type !== 'jsonrpc' || !jsonrpc) {
            logger.error(`{tunnel} an unknown command came: ${type}`);
            return null;
        }
        const response = await this.mcpServer.fetch(requestFor(one, signal));
        const text = await response.text();
        if (jsonrpc.id === undefined) {
            return { resp_type: 'notify_ack', resp_code: response.status };
        }
        const found = answerIn(text, jsonrpc.id);
        return found
            ? {
                resp_type: 'jsonrpc_response', resp_code: response.status,
                resp_json: found,
                resp_headers: { 'Content-Type': ['application/json'] }
            }
            : failedAnswer(jsonrpc.id);
    }
}

class TunnelApi {
    private readonly tunnelUrl: string;
    private readonly headers: Record<string, string>;
    private nextShardToken: string | null = null;

    constructor(
        { name, version }: McpDefinition,
        { tunnel, key, base = OPENAI_URL }: OpenAiTunnel
    ) {
        this.tunnelUrl = `${base}/v1/tunnels/${tunnel}`;
        this.headers = {
            Authorization: `Bearer ${key}`,
            'X-Tunnel-Client-Name': name,
            'X-Tunnel-Client-Version': version,
            'X-Tunnel-Client-Instance-Id': randomUUID(),
            'X-Tunnel-Client-Wire-Protocol-Version': '2026-08-25',
            'X-Tunnel-MCP-Server-Info':
                '{"version":1,"channels":[{"name":"main"}]}'
        };
    }

    private send(
        path: string, signal: AbortSignal, more: RequestInit = {},
        headers: Record<string, string> = {}
    ): Promise<Response> {
        return fetch(this.tunnelUrl + path, {
            ...more, redirect: 'error', signal,
            headers: { ...this.headers, ...headers }
        });
    }

    private async get(
        path: string, signal: AbortSignal,
        headers: Record<string, string> = {}
    ): Promise<Response> {
        const response = await this.send(path, signal, {}, headers);
        if (REFUSED_STATUSES.includes(response.status)) {
            throw new TunnelRefused(response.status === 404
                ? 'OpenAI does not know this tunnel. Look at its id'
                : 'OpenAI refused the key. It needs Tunnels Read and Use, '
                    + 'in the organization of the tunnel');
        }
        return response;
    }

    async fetchName(stop: AbortSignal): Promise<string> {
        const response = await this.get('', AbortSignal.any([
            stop, AbortSignal.timeout(POLL_WAIT)
        ]));
        if (!response.ok) {
            throw new Error(`OpenAI answered ${response.status}. Try again `
                + 'in a minute');
        }
        return tunnelInfo.parse(await response.json()).name;
    }

    async pollCommands(stop: AbortSignal): Promise<unknown[]> {
        const shardToken = this.nextShardToken;
        this.nextShardToken = null;
        const response = await this.get(
            `/poll?limit=${MAX_COMMANDS}&timeout_ms=${POLL_WAIT}`,
            AbortSignal.any([stop, AbortSignal.timeout(POLL_TIMEOUT)]),
            shardToken ? { [SHARD_HEADER]: shardToken } : {}
        );
        if (![200, 204].includes(response.status)) {
            await response.body?.cancel();
            throw new PollFailed(response);
        }
        const { commands } = response.status === 200
            ? pollAnswer.parse(await response.json())
            : { commands: [] };
        this.nextShardToken = response.headers.get(SHARD_HEADER) ?? shardToken;
        return commands;
    }

    sendAnswer(
        { request_id, channel, shard_token }: Command, given: Answer,
        signal: AbortSignal
    ): Promise<Response> {
        return this.send('/response', signal, {
            method: 'POST',
            body: JSON.stringify({
                request_id, ...channel ? { channel } : {}, ...given
            })
        }, { 'Content-Type': 'application/json', [SHARD_HEADER]: shard_token });
    }
}

class TunnelListener {
    private readonly answers: McpAnswers;
    private readonly openCalls = new Set<Promise<void>>();
    private failedPolls = 0;

    constructor(
        definition: McpDefinition,
        private readonly api: TunnelApi,
        private readonly stopSignal: AbortSignal
    ) {
        this.answers = new McpAnswers(definition);
    }

    async listen(): Promise<void> {
        while (!this.stopSignal.aborted) {
            if (this.openCalls.size >= MAX_COMMANDS) {
                await Promise.race(this.openCalls);
                continue;
            }
            await this.takeNextBatch();
        }
        await Promise.all(this.openCalls);
    }

    private async takeNextBatch(): Promise<void> {
        try {
            const commands = await this.api.pollCommands(this.stopSignal);
            if (this.failedPolls) {
                logger.info('{tunnel} connected again');
            }
            this.failedPolls = 0;
            commands.forEach(one => withLogId(() => this.startCall(one)));
        } catch (err) {
            if (this.stopSignal.aborted) {
                return;
            }
            if (err instanceof TunnelRefused) {
                throw err;
            }
            await this.waitAfterFailure(err);
        }
    }

    private async waitAfterFailure(err: unknown): Promise<void> {
        if (!this.failedPolls) {
            logger.error('{tunnel} the tunnel dropped, trying again: '
                + errorText(err));
        }
        const response = err instanceof PollFailed ? err.response : null;
        await sleep(pauseAfter(this.failedPolls++, response), undefined, {
            signal: this.stopSignal
        }).catch(() => {});
    }

    private startCall(data: unknown): void {
        const { success, data: one, error } = command.safeParse(data);
        if (!success) {
            logger.error(`{tunnel} a command came broken: ${error.message}`);
            return;
        }
        const limit = limitOf(one.response_timeout);
        if (limit <= 0) {
            new TunnelLogger(one).logClosed();
            return;
        }
        const until = AbortSignal.any([
            this.stopSignal, AbortSignal.timeout(Math.ceil(limit))
        ]);
        const ended = this.runCall(one, until)
            .catch(err => {
                if (!this.stopSignal.aborted) {
                    logger.error('{tunnel} a call was left without an '
                        + `answer: ${errorText(err)}`);
                }
            })
            .finally(() => this.openCalls.delete(ended));
        this.openCalls.add(ended);
    }

    private async runCall(one: Command, until: AbortSignal): Promise<void> {
        const callLog = new TunnelLogger(one);
        const given = await this.answerOrFail(one, until);
        if (until.aborted || !given) {
            callLog.logClosed();
            until.throwIfAborted();
            return;
        }
        callLog.logStatus(given.resp_code);
        await this.deliverAnswer(one, given, until);
    }

    private async answerOrFail(
        one: Command, until: AbortSignal
    ): Promise<Answer | null> {
        try {
            return await this.answers.answerTo(one, until);
        } catch (err) {
            if (until.aborted) {
                return null;
            }
            logger.error(`{tunnel} a call failed: ${errorText(err)}`);
            const asked = one.jsonrpc?.id;
            return asked === undefined ? null : failedAnswer(asked);
        }
    }

    private async deliverAnswer(
        one: Command, given: Answer, signal: AbortSignal, tries = 0
    ): Promise<void> {
        const response = await this.api.sendAnswer(one, given, signal)
            .catch(err => {
                signal.throwIfAborted();
                logger.error('{tunnel} the answer did not go: '
                    + errorText(err));
                return null;
            });
        await response?.body?.cancel();
        if (!response || RETRY_STATUSES.includes(response.status)) {
            await sleep(pauseAfter(tries, response), undefined, { signal });
            return this.deliverAnswer(one, given, signal, tries + 1);
        }
        if (!response.ok) {
            logger.error('{tunnel} OpenAI refused an answer: '
                + `${response.status}`);
        }
    }
}

export async function openTunnel(
    definition: McpDefinition, given: OpenAiTunnel, stop: AbortSignal
): Promise<{ name: string; ended: Promise<void> }> {
    const api = new TunnelApi(definition, given);
    const name = await api.fetchName(stop);
    return { name, ended: new TunnelListener(definition, api, stop).listen() };
}
