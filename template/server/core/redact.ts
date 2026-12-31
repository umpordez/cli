export const REDACTED = '[redacted]';

const SENSITIVE_KEY = new RegExp('pass|token|secret|signature'
    + '|authorization|cookie|(api|access|private)[-_]?key', 'i');

const SENSITIVE_PARAM = /^code$|pass|token|secret|signature/i;

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
const LOOKS_SECRET = /^(?=.*\d)[\w.~:%-]{20,}$/;

const MAX_DEPTH = 6;

export function redactUrl(url: string): string {
    const [path = '', query] = url.split('?', 2);
    const tokenInPath = /(\/(?:reset-password|recover)\/)[^/?#]+/g;
    const safePath = path.replace(tokenInPath, `$1${REDACTED}`);

    if (query === undefined) {
        return safePath;
    }

    const safeQuery = query.split('&').map(pair => {
        const [key = ''] = pair.split('=', 1);
        return SENSITIVE_PARAM.test(key) ? `${key}=${REDACTED}` : pair;
    }).join('&');

    return `${safePath}?${safeQuery}`;
}

export function redactPath(path: string): string {
    return path.split('/').map(part =>
        LOOKS_SECRET.test(part) && !UUID.test(part) ? REDACTED : part
    ).join('/');
}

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
