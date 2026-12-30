export type ErrorCode = 'invalid' | 'notFound' | 'unavailable';

export class ToolError extends Error {
    constructor(
        readonly code: ErrorCode,
        message: string,
        readonly next = ''
    ) {
        super(message);
    }
}

export const INTERNAL = 'internal: The server failed while running this. '
    + 'It was logged. The same call will fail again: tell the person';

export function explain(err: unknown): string {
    if (err instanceof ToolError) {
        return [`${err.code}: ${err.message}.`, err.next]
            .filter(Boolean).join(' ');
    }
    return INTERNAL;
}
