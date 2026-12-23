export const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type Level = typeof LEVELS[number];

export interface Logger {
    debug(message: string, context?: unknown): void;
    info(message: string, context?: unknown): void;
    warn(message: string, context?: unknown): void;
    error(message: string, context?: unknown): void;
}

const SECRET_KEY = /token|secret|password|authorization|cookie|key/i;
const REDACTED = '[redacted]';

export function redact(value: unknown): unknown {
    if (value instanceof Error) {
        return value.stack ?? value.message;
    }
    if (Array.isArray(value)) {
        return value.map(redact);
    }
    if (value === null || typeof value !== 'object') {
        return value;
    }
    return Object.fromEntries(Object.entries(value).map(
        ([key, inner]) => [key, SECRET_KEY.test(key) ? REDACTED : redact(inner)]
    ));
}

function toStderr(line: string): void {
    process.stderr.write(line);
}

export function makeLogger(
    minimum: Level, write: (line: string) => void = toStderr
): Logger {
    const says = (level: Level) => (message: string, context?: unknown) => {
        if (LEVELS.indexOf(level) < LEVELS.indexOf(minimum)) {
            return;
        }
        const shown = redact(context);
        const tail = shown === undefined
            ? ''
            : ` ${typeof shown === 'string' ? shown : JSON.stringify(shown)}`;
        write(`${new Date().toISOString()} ${level} ${message}${tail}\n`);
    };
    return {
        debug: says('debug'),
        info: says('info'),
        warn: says('warn'),
        error: says('error')
    };
}
