import type { ServerResponse } from 'node:http';
import logger, { logId, newLogId, withLogId, type Logger } from './logger.js';

type Level = 'debug' | 'info' | 'warn' | 'error';

function levelOf(status: number, isRoutine: boolean): Level {
    if (status >= 500) {
        return 'error';
    }
    if (status >= 400) {
        return 'warn';
    }
    return isRoutine ? 'debug' : 'info';
}

export class RequestLogger {
    protected id = logId() ?? newLogId();
    private readonly startedAt = Date.now();

    constructor(
        private readonly title: string,
        private readonly isRoutine = false,
        private readonly log: Logger = logger
    ) {}

    follow(res: ServerResponse, handle: () => void): void {
        this.id = newLogId();
        res.setHeader('X-Request-Id', this.id);
        res.on('close', () => res.writableFinished
            ? this.logStatus(res.statusCode)
            : this.logClosed());
        withLogId(handle, this.id);
    }

    logStatus(status: number): void {
        this.writeLine(levelOf(status, this.isRoutine), `http=${status}`);
    }

    logClosed(): void {
        this.writeLine('info', 'closed');
    }

    protected describeCall(): string {
        return this.title;
    }

    protected writeLine(level: Level, end: string, why = ''): void {
        const took = `${Date.now() - this.startedAt}ms`;
        const line = [this.describeCall(), ':', end, took, why].join(' ');
        withLogId(() => this.log[level](line.trimEnd()), this.id);
    }
}
