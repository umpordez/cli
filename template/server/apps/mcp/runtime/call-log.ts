import type { McpServer } from '@modelcontextprotocol/server';
import { withLogId, type Logger } from '#core/logger.js';
import { LoggedCall } from '#core/request-log.js';
import { callName, oneLine } from './call-name.js';

type Middleware = Parameters<McpServer['server']['use']>[1];
type Result = Awaited<ReturnType<Middleware>>;

const LOGGED = [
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

class McpCall extends LoggedCall {
    constructor(request: object, log: Logger) {
        super(`{mcp} ${callName(request)}`, undefined, log);
    }

    async run(answer: () => Promise<Result>): Promise<Result> {
        try {
            const result = await withLogId(answer, this.id);
            this.end(result);
            return result;
        } catch (err) {
            this.write('warn', 'refused', oneLine(
                err instanceof Error ? err.message : String(err)
            ));
            throw err;
        }
    }

    private end({ isError, content }: Result): void {
        if (isError) {
            this.write('warn', 'failed', wrongInput(content));
            return;
        }
        this.write('info', 'ok');
    }
}

export function logCalls({ server }: McpServer, log: Logger): void {
    for (const method of LOGGED) {
        server.use(method, (request, ctx, next) =>
            new McpCall(request, log).run(() => next(request, ctx)));
    }
}
