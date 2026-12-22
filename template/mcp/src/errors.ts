import { prettifyError, ZodError } from 'zod';

export const ERROR_CODES = [
    'invalid', 'notFound', 'unavailable', 'internal'
] as const;

export type ErrorCode = typeof ERROR_CODES[number];

export class ToolError extends Error {
    constructor(
        readonly code: Exclude<ErrorCode, 'internal'>,
        message: string,
        readonly next = ''
    ) {
        super(message);
    }
}

const INVALID_NEXT = 'Send the shape the input schema of this tool asks for';
const INTERNAL = 'internal: The server failed while running this. It was '
    + 'logged. The same call will fail again: tell the person';

export function explain(err: unknown): string {
    if (err instanceof ZodError) {
        return `invalid: ${prettifyError(err)}\n${INVALID_NEXT}`;
    }
    if (err instanceof ToolError) {
        return [`${err.code}: ${err.message}.`, err.next]
            .filter(Boolean).join(' ');
    }
    return INTERNAL;
}
