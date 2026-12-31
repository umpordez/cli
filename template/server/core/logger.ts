import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import util from 'node:util';
import { redact } from './redact.js';

const isTTYout = Boolean(process.stdout.isTTY);
const isTTYerr = Boolean(process.stderr.isTTY);

const colors = {
    green: isTTYout ? '\x1b[32m' : '',
    yellow: isTTYout ? '\x1b[33m' : '',
    red: isTTYerr ? '\x1b[31m' : '',
    cyan: isTTYout ? '\x1b[36m' : '',
    reset: (isTTYout || isTTYerr) ? '\x1b[0m' : ''
};

const logIds = new AsyncLocalStorage<string>();

export const logId = (): string | undefined => logIds.getStore();

export const newLogId = (): string => randomUUID().slice(0, 8);

export function withLogId<T>(
    run: () => T, id = logId() ?? newLogId()
): T {
    return logIds.run(id, run);
}

function start(level: string, color: string): string {
    const id = logId();
    return `${new Date().toISOString()} ~ ${color}${level}${colors.reset} `
        + (id ? `r=${id} ` : '');
}

type LoggerData =
    | Record<string, unknown>
    | Error
    | unknown;

function fmt(data?: LoggerData): string {
    if (data === undefined || data === null) {
        return '';
    }
    if (data instanceof Error) {
        return ' ' + util.inspect(
            { error: data.message, stack: data.stack },
            { depth: 4, colors: isTTYout }
        );
    }
    return ' ' + util.inspect(
        redact(data), { depth: 4, colors: isTTYout }
    );
}

const logger = {
    info(message: string, data?: LoggerData): void {
        console.log(
            start('{info}', colors.green)
            + `${message}${fmt(data)}`
        );
    },

    warn(message: string, data?: LoggerData): void {
        console.warn(
            start('{warn}', colors.yellow)
            + `${message}${fmt(data)}`
        );
    },

    error(message: string | Error, data?: LoggerData): void {
        if (message instanceof Error) {
            console.error(
                start('!error!', colors.red)
                + `${message.message}${fmt(data)}`
            );
            if (message.stack) {
                console.error(message.stack);
            }
            return;
        }
        console.error(
            start('!error!', colors.red)
            + `${message}${fmt(data)}`
        );
    },

    debug(message: string, data?: LoggerData): void {
        if (process.env.DEBUG) {
            console.debug(
                start('{debug}', colors.cyan)
                + `${message}${fmt(data)}`
            );
        }
    }
};

export type Logger = typeof logger;

export default logger;
