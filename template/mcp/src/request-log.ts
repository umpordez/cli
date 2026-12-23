import { z } from 'zod';

const LONGEST_NAME = 64;
const LONGEST_LINE = 300;

const named = z.object({
    method: z.string().catch(''),
    params: z.object({ name: z.string() }).optional().catch(undefined)
});

const safe = (name: string): string =>
    name.slice(0, LONGEST_NAME).replace(/[^\w./-]/g, '');

export const oneLine = (text: string): string =>
    text.slice(0, LONGEST_LINE).replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ');

export function callName(message: object, fallback = 'unknown'): string {
    const { method, params } = named.parse(message);
    const tool = method === 'tools/call' ? params?.name : undefined;
    return [method || fallback, tool ?? ''].map(safe).join(' ').trimEnd();
}

export interface Log {
    debug(message: string): void;
    info(message: string): void;
    warn(message: string, context?: unknown): void;
    error(message: string, context?: unknown): void;
}

const say = (method: 'log' | 'warn' | 'error') =>
    (message: string, context?: unknown): void => {
        console[method](
            `${new Date().toISOString()} ${message}`,
            ...context === undefined ? [] : [context]
        );
    };

const info = say('log');

export const consoleLog: Log = {
    debug: message => {
        if (process.env.DEBUG) {
            info(message);
        }
    },
    info,
    warn: say('warn'),
    error: say('error')
};

export interface Handled {
    call: string;
    started: number;
    status?: number | undefined;
    isRoutine?: boolean;
}

export function logCall(
    log: Log, { call, started, status, isRoutine = false }: Handled
): void {
    const line = `${call} : ${status ? `http=${status}` : 'closed'} `
        + `${Date.now() - started}ms`;
    if (!status) {
        log.info(line);
    } else if (status >= 500) {
        log.error(line);
    } else if (status >= 400) {
        log.warn(line);
    } else if (isRoutine) {
        log.debug(line);
    } else {
        log.info(line);
    }
}
