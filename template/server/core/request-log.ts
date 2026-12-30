import logger from './logger.js';

export interface Handled {
    call: string;
    started: number;
    status?: number | undefined;
    isRoutine?: boolean;
}

export function logCall(
    { call, started, status, isRoutine = false }: Handled
): void {
    const line = `${call} : ${status ? `http=${status}` : 'closed'} `
        + `${Date.now() - started}ms`;
    if (!status) {
        logger.info(line);
    } else if (status >= 500) {
        logger.error(line);
    } else if (status >= 400) {
        logger.warn(line);
    } else if (isRoutine) {
        logger.debug(line);
    } else {
        logger.info(line);
    }
}
