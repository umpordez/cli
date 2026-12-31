import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import logger, { withLogId } from '#core/logger.js';
import { LoggedCall } from '#core/request-log.js';
import { callName } from '../call-name.js';
import { makeServer, type Parts } from '../server.js';
import { errorText } from './files.js';

const OPENAI = 'https://api.openai.com';
const BATCH = 25;
const POLL_WAIT = 15_000;
const POLL_LIMIT = 60_000;
const CALL_LIMIT = 120_000;
const FIRST_WAIT = 1000;
const LONGEST_WAIT = 60_000;
const HINT = 'X-Tunnel-Shard-Token';
const REFUSED = [401, 403, 404];
const TRY_AGAIN = [408, 429, 502, 503, 504];
const UNITS: Record<string, number> = {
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

const batch = z.object({ commands: z.array(z.unknown()) });
const about = z.object({ name: z.string() });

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

const nameOf = ({ command_type: type, jsonrpc }: Command): string =>
    `{tunnel} ${callName(jsonrpc ?? {}, type)}`;

export function limitOf(timeout: string | null | undefined): number {
    const [, amount, unit = ''] =
        /^(\d+)(ns|us|ms|s|m|h)$/.exec(timeout ?? '') ?? [];
    return amount === undefined
        ? CALL_LIMIT
        : Math.min(Number(amount) * (UNITS[unit] ?? 1), CALL_LIMIT);
}

function waitFor(tries: number, response?: Response): number {
    const asked = Number(response?.headers.get('Retry-After')) * 1000 || 0;
    const wait = FIRST_WAIT * 2 ** Math.min(tries, 6);
    return Math.min(
        Math.max(asked, wait * (0.5 + Math.random() / 2)), LONGEST_WAIT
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

const failed = (asked: string | number): Answer => ({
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

class Answers {
    private readonly server: ReturnType<typeof createMcpHandler>;

    constructor(parts: Parts) {
        this.server = createMcpHandler(() => makeServer(parts));
    }

    async to(one: Command, signal: AbortSignal): Promise<Answer | undefined> {
        const { command_type: type, jsonrpc } = one;
        if (type === 'session_termination') {
            return {
                resp_type: 'session_termination_response', resp_code: 204
            };
        }
        if (type !== 'jsonrpc' || !jsonrpc) {
            logger.error(`{tunnel} an unknown command came: ${type}`);
            return undefined;
        }
        const response = await this.server.fetch(requestFor(one, signal));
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
            : failed(jsonrpc.id);
    }
}

class TunnelApi {
    private readonly url: string;
    private readonly headers: Record<string, string>;
    private hint: string | null = null;

    constructor(
        { name, version }: Parts,
        { tunnel, key, base = OPENAI }: OpenAiTunnel
    ) {
        this.url = `${base}/v1/tunnels/${tunnel}`;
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
        return fetch(this.url + path, {
            ...more, redirect: 'error', signal,
            headers: { ...this.headers, ...headers }
        });
    }

    private async read(
        path: string, signal: AbortSignal,
        headers: Record<string, string> = {}
    ): Promise<Response> {
        const response = await this.send(path, signal, {}, headers);
        if (REFUSED.includes(response.status)) {
            throw new TunnelRefused(response.status === 404
                ? 'OpenAI does not know this tunnel. Look at its id'
                : 'OpenAI refused the key. It needs Tunnels Read and Use, '
                    + 'in the organization of the tunnel');
        }
        return response;
    }

    async name(stop: AbortSignal): Promise<string> {
        const response = await this.read('', AbortSignal.any([
            stop, AbortSignal.timeout(POLL_WAIT)
        ]));
        if (!response.ok) {
            throw new Error(`OpenAI answered ${response.status}. Try again `
                + 'in a minute');
        }
        return about.parse(await response.json()).name;
    }

    async poll(stop: AbortSignal): Promise<unknown[]> {
        const { hint } = this;
        this.hint = null;
        const response = await this.read(
            `/poll?limit=${BATCH}&timeout_ms=${POLL_WAIT}`,
            AbortSignal.any([stop, AbortSignal.timeout(POLL_LIMIT)]),
            hint ? { [HINT]: hint } : {}
        );
        if (![200, 204].includes(response.status)) {
            await response.body?.cancel();
            throw new PollFailed(response);
        }
        const { commands } = response.status === 200
            ? batch.parse(await response.json())
            : { commands: [] };
        this.hint = response.headers.get(HINT) ?? hint;
        return commands;
    }

    deliver(
        { request_id, channel, shard_token }: Command, given: Answer,
        signal: AbortSignal
    ): Promise<Response> {
        return this.send('/response', signal, {
            method: 'POST',
            body: JSON.stringify({
                request_id, ...channel ? { channel } : {}, ...given
            })
        }, { 'Content-Type': 'application/json', [HINT]: shard_token });
    }
}

class TunnelListener {
    private readonly answers: Answers;
    private readonly working = new Set<Promise<void>>();
    private tries = 0;

    constructor(
        parts: Parts,
        private readonly api: TunnelApi,
        private readonly stop: AbortSignal
    ) {
        this.answers = new Answers(parts);
    }

    async listen(): Promise<void> {
        while (!this.stop.aborted) {
            if (this.working.size >= BATCH) {
                await Promise.race(this.working);
                continue;
            }
            await this.takeNext();
        }
        await Promise.all(this.working);
    }

    private async takeNext(): Promise<void> {
        try {
            const commands = await this.api.poll(this.stop);
            if (this.tries) {
                logger.info('{tunnel} connected again');
            }
            this.tries = 0;
            commands.forEach(one => withLogId(() => this.take(one)));
        } catch (err) {
            if (this.stop.aborted) {
                return;
            }
            if (err instanceof TunnelRefused) {
                throw err;
            }
            await this.waitAfter(err);
        }
    }

    private async waitAfter(err: unknown): Promise<void> {
        if (!this.tries) {
            logger.error('{tunnel} the tunnel dropped, trying again: '
                + errorText(err));
        }
        const response = err instanceof PollFailed ? err.response : undefined;
        await sleep(waitFor(this.tries++, response), undefined, {
            signal: this.stop
        }).catch(() => {});
    }

    private take(data: unknown): void {
        const { success, data: one, error } = command.safeParse(data);
        if (!success) {
            logger.error(`{tunnel} a command came broken: ${error.message}`);
            return;
        }
        const limit = limitOf(one.response_timeout);
        if (limit <= 0) {
            new LoggedCall(nameOf(one)).close();
            return;
        }
        const until = AbortSignal.any([
            this.stop, AbortSignal.timeout(Math.ceil(limit))
        ]);
        const ended = this.work(one, until)
            .catch(err => {
                if (!this.stop.aborted) {
                    logger.error('{tunnel} a call was left without an '
                        + `answer: ${errorText(err)}`);
                }
            })
            .finally(() => this.working.delete(ended));
        this.working.add(ended);
    }

    private async work(one: Command, until: AbortSignal): Promise<void> {
        const call = new LoggedCall(nameOf(one));
        const given = await this.answer(one, until);
        if (until.aborted || !given) {
            call.close();
        } else {
            call.answer(given.resp_code);
        }
        until.throwIfAborted();
        if (given) {
            await this.deliver(one, given, until);
        }
    }

    private async answer(
        one: Command, until: AbortSignal
    ): Promise<Answer | undefined> {
        try {
            return await this.answers.to(one, until);
        } catch (err) {
            if (until.aborted) {
                return undefined;
            }
            logger.error(`{tunnel} a call failed: ${errorText(err)}`);
            const asked = one.jsonrpc?.id;
            return asked === undefined ? undefined : failed(asked);
        }
    }

    private async deliver(
        one: Command, given: Answer, signal: AbortSignal, tries = 0
    ): Promise<void> {
        const response = await this.api.deliver(one, given, signal)
            .catch(err => {
                signal.throwIfAborted();
                logger.error('{tunnel} the answer did not go: '
                    + errorText(err));
                return undefined;
            });
        await response?.body?.cancel();
        if (!response || TRY_AGAIN.includes(response.status)) {
            await sleep(waitFor(tries, response), undefined, { signal });
            return this.deliver(one, given, signal, tries + 1);
        }
        if (!response.ok) {
            logger.error('{tunnel} OpenAI refused an answer: '
                + `${response.status}`);
        }
    }
}

export async function openTunnel(
    parts: Parts, given: OpenAiTunnel, stop: AbortSignal
): Promise<{ name: string; ended: Promise<void> }> {
    const api = new TunnelApi(parts, given);
    const name = await api.name(stop);
    return { name, ended: new TunnelListener(parts, api, stop).listen() };
}
