import type { McpServer } from '@modelcontextprotocol/server';
import { withLogId, type Logger } from '#core/logger.js';
import { RequestLogger } from '#core/request-logger.js';
import { callName, oneLine } from './call-name.js';

type Middleware = Parameters<McpServer['server']['use']>[1];
type Result = Awaited<ReturnType<Middleware>>;

const LOGGED_METHODS = [
    'initialize', 'server/discover', 'ping',
    'tools/list', 'tools/call',
    'resources/list', 'resources/templates/list', 'resources/read',
    'prompts/list', 'prompts/get'
];

function wrongInput(content: unknown): string {
    const [why = ''] = /Input validation error: [^"\\]+/
        .exec(JSON.stringify(content) ?? '') ?? [];
    return oneLine(why);
}

class McpLogger extends RequestLogger {
    constructor(request: object, log: Logger) {
        super(`{mcp} ${callName(request)}`, false, log);
    }

    async run(answer: () => Promise<Result>): Promise<Result> {
        try {
            const result = await withLogId(answer, this.id);
            this.logResult(result);
            return result;
        } catch (err) {
            this.writeLine('warn', 'refused', oneLine(
                err instanceof Error ? err.message : String(err)
            ));
            throw err;
        }
    }

    private logResult({ isError, content }: Result): void {
        if (isError) {
            this.writeLine('warn', 'failed', wrongInput(content));
            return;
        }
        this.writeLine('info', 'ok');
    }
}

export function logCalls({ server }: McpServer, log: Logger): void {
    for (const method of LOGGED_METHODS) {
        server.use(method, (request, ctx, next) =>
            new McpLogger(request, log).run(() => next(request, ctx)));
    }
}
