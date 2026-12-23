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
