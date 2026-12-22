import http from 'node:http';
import type { Readable, Writable } from 'node:stream';
import { ZodError } from 'zod';
import { HttpError } from '../errors.js';
import { listen } from '../http.js';
import { VERSION } from '../root.js';
import { failure } from '../tools.js';
import { PORT_ENV } from './env.js';
import { makeMcpHttp } from './http.js';
import { GUIDE, STARTERS } from './prompts.js';
import { Mcp } from './protocol/server.js';
import { serveStdio } from './protocol/stdio.js';
import type { Tool } from './protocol/tool.js';

/**
 * The server over a list of tools. `explain`: what to do about an error
 * that is not of a tool, as the terminal would say it.
 */
export function makeMcp(
    tools: Tool[], explain: (err: unknown) => string = failure
): Mcp {
    return new Mcp({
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

/**
 * `{{PROJECT_SLUG}} mcp`: this app for the AI app the person already
 * uses. Over stdio it ends when the app closes it; with `port`, it
 * listens there until stopped.
 */
export async function startMcp({
    tools, port, explain, input = process.stdin, output = process.stdout
}: {
    tools: Tool[];
    /** Listens here, for the apps that connect to an address. */
    port?: number;
    explain(err: unknown): string;
    input?: Readable;
    output?: Writable;
}): Promise<void> {
    const mcp = makeMcp(tools, explain);
    if (port === undefined) {
        await serveStdio(mcp, input, output);
        return;
    }
    try {
        await listen(http.createServer(makeMcpHttp(mcp)), port);
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
            throw err;
        }
        throw new Error(`Port ${port} is in use. Is "{{PROJECT_SLUG}} mcp `
            + `--http" already running? Otherwise set ${PORT_ENV} to a `
            + 'free one.', { cause: err });
    }
}
