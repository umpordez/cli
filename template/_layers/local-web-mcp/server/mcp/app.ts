import { once } from 'node:events';
import type http from 'node:http';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
    StdioServerTransport
} from '@modelcontextprotocol/sdk/server/stdio.js';
import { ZodError } from 'zod';
import { HttpError } from '../errors.js';
import { VERSION } from '../root.js';
import { failure } from '../tools.js';
import { PORT_ENV } from './env.js';
import { NAME } from './http.js';
import { GUIDE, STARTERS } from './prompts.js';
import { listen, LOOPBACK, makeHttpServer } from './runtime/http.js';
import { makeServer } from './runtime/server.js';
import type { Tool } from './runtime/tool.js';

type Explain = (err: unknown) => string;

const MAX_BODY_BYTES = 1024 * 1024;

export function makeMcp(tools: Tool[], explain: Explain = failure): McpServer {
    return makeServer({
        name: '{{PROJECT_SLUG}}',
        version: VERSION,
        tools,
        starters: STARTERS,
        guide: GUIDE,
        explain: err => err instanceof HttpError || err instanceof ZodError
            ? failure(err)
            : explain(err)
    });
}

export function makeMcpHttp(tools: Tool[], explain?: Explain): http.Server {
    return makeHttpServer(() => makeMcp(tools, explain), {
        name: NAME,
        hosts: LOOPBACK,
        origins: [],
        maxBodyBytes: MAX_BODY_BYTES
    });
}

async function serveStdio(tools: Tool[], explain: Explain): Promise<void> {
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
    await makeMcp(watched, explain).connect(new StdioServerTransport());
    await once(process.stdin, 'end');
    await Promise.allSettled(running);
}

export async function startMcp({ tools, port, explain }: {
    tools: Tool[];
    port?: number;
    explain: Explain;
}): Promise<void> {
    if (port === undefined) {
        await serveStdio(tools, explain);
        return;
    }
    try {
        await listen(makeMcpHttp(tools, explain), '127.0.0.1', port);
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
            throw err;
        }
        throw new Error(`Port ${port} is in use. Is "{{PROJECT_SLUG}} mcp `
            + `--http" already running? Otherwise set ${PORT_ENV} to a `
            + 'free one.', { cause: err });
    }
}
