import logger, { type Logger } from './logger.js';

export interface Handled {
    call: string;
    started: number;
    status?: number | undefined;
    isRoutine?: boolean;
}

export function logCall(
    { call, started, status, isRoutine = false }: Handled,
    log: Logger = logger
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
