/**
 * Keeps secrets out of the logs. Everything logged about a request
 * (URL, data) goes through here first.
 */

export const REDACTED = '[redacted]';

// Names of object keys and query parameters whose value is a secret.
const SENSITIVE_KEY = /pass|token|secret|signature|authorization|cookie/i;

// OAuth sends its one-time `code` in the query string.
const SENSITIVE_PARAM = /^code$|pass|token|secret|signature/i;

// Path segments followed by a one-time token: /reset-password/<token>.
const TOKEN_IN_PATH = /(\/(?:reset-password|recover)\/)[^/?#]+/g;

const MAX_DEPTH = 6;

/** A URL or path without the tokens it carries. */
export function redactUrl(url: string): string {
    const [path, query] = url.split('?', 2);
    const safePath = path.replace(TOKEN_IN_PATH, `$1${REDACTED}`);

    if (query === undefined) {
        return safePath;
    }

    const safeQuery = query.split('&').map(pair => {
        const key = pair.split('=', 1)[0];
        return SENSITIVE_PARAM.test(key) ? `${key}=${REDACTED}` : pair;
    }).join('&');

    return `${safePath}?${safeQuery}`;
}

/** A deep copy of `value` with the value of every sensitive key hidden. */
export function redact<T>(value: T, depth: number = 0): T {
    if (
        value === null
        || typeof value !== 'object'
        || value instanceof Date
        || value instanceof Error
        || Buffer.isBuffer(value)
    ) {
        return value;
    }
    if (depth > MAX_DEPTH) {
        return '[truncated]' as T;
    }
    if (Array.isArray(value)) {
        return value.map(item => redact(item, depth + 1)) as T;
    }

    const copy: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) {
        copy[key] = SENSITIVE_KEY.test(key)
            ? REDACTED
            : redact(inner, depth + 1);
    }
    return copy as T;
}
