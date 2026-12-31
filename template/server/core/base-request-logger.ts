import type { ServerResponse } from 'node:http';
import { BaseLogger } from './base-logger.js';
import { newLogId, withLogId } from './logger.js';

export class RequestLogger extends BaseLogger {
    constructor(
        private readonly res: ServerResponse,
        title: string,
        private readonly isRoutine = false
    ) {
        super(title, newLogId());
    }

    run(handle: () => void): void {
        this.res.setHeader('X-Request-Id', this.id);
        this.res.on('close', () => this.logEnd());
        withLogId(handle, this.id);
    }

    private logEnd(): void {
        if (!this.res.writableFinished) {
            this.logClosed();
            return;
        }
        this.logStatus(this.res.statusCode, this.isRoutine);
    }
}
