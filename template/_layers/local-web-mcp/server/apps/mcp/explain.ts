import type { ErrorCode } from '#shared/errors.js';
import { HttpError } from '#core/errors.js';
import { explain as explainTool } from './runtime/errors.js';

const NEXT_STEPS: Partial<Record<ErrorCode, string>> = {
    notFound: 'Ids come from find_items, never from memory: call it first'
};

export function explain(err: unknown): string {
    if (!(err instanceof HttpError)) {
        return explainTool(err);
    }
    return [
        `${err.code}:`, err.detail && `${err.detail}.`, NEXT_STEPS[err.code]
    ].filter(Boolean).join(' ');
}
