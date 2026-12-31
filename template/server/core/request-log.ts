import type { ServerResponse } from 'node:http';
import logger, { newLogId, withLogId } from './logger.js';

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

export function logRequest(
    res: ServerResponse,
    { nameCall, isRoutine = false }:
        { nameCall: () => string; isRoutine?: boolean },
    handle: () => void
): void {
    const id = newLogId();
    const started = Date.now();

    res.setHeader('X-Request-Id', id);
    res.on('close', () => withLogId(() => logCall({
        call: nameCall(),
        started,
        status: res.writableFinished ? res.statusCode : undefined,
        isRoutine
    }), id));
    withLogId(handle, id);
}
