import type http from 'node:http';
import { finished } from 'node:stream/promises';
import type { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import logger from '#core/logger.js';
import { logOutgoing } from '#core/outgoing-log.js';
import { PORT_ENV } from './env.js';
import { NAME } from './health.js';
import { defineMcp, type ExplainDatabase } from './registry.js';
import { listen, LOOPBACK, makeHttpServer } from './runtime/http.js';
import { makeServer } from './runtime/server.js';
import type { Tool } from './runtime/tool.js';

const MAX_BODY_BYTES = 1024 * 1024;

export function makeMcp(tools: Tool[], explain?: ExplainDatabase): McpServer {
    return makeServer(defineMcp(tools, explain));
}

export function makeMcpHttp(
    tools: Tool[], explain?: ExplainDatabase
): http.Server {
    return makeHttpServer(() => makeMcp(tools, explain), {
        name: NAME,
        hosts: LOOPBACK,
        origins: [],
        maxBodyBytes: MAX_BODY_BYTES
    });
}

async function answerStdio(
    tools: Tool[], explain: ExplainDatabase
): Promise<void> {
    const running = new Set<Promise<unknown>>();
    const watched = tools.map(tool => ({
        ...tool,
        run: (input: unknown, signal: AbortSignal) => {
            const answer = tool.run(input, signal)
                .finally(() => running.delete(answer));
            running.add(answer);
            return answer;
        }
    }));
    const serving = serveStdio(() => makeMcp(watched, explain), {
        onerror: err => logger.error('{mcp} stdio', err)
    });
    await finished(process.stdin, { writable: false }).catch((err: unknown) => {
        logger.error('{mcp} the input broke', err);
    });
    await serving.close();
    await Promise.allSettled(running);
}

export async function startMcp({ tools, port, explain }: {
    tools: Tool[];
    port?: number;
    explain: ExplainDatabase;
}): Promise<void> {
    logOutgoing();
    if (port === undefined) {
        await answerStdio(tools, explain);
        return;
    }
    await listen(
        makeMcpHttp(tools, explain), '127.0.0.1', port, PORT_ENV
    );
}
