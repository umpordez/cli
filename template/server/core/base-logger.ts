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

export abstract class BaseLogger {
    private readonly startedAt = Date.now();

    constructor(
        private readonly title: string,
        protected readonly id = logId() ?? newLogId(),
        private readonly log: Logger = logger
    ) {}

    protected describeCall(): string {
        return this.title;
    }

    protected writeLine(level: Level, end: string, why = ''): void {
        const took = `${Date.now() - this.startedAt}ms`;
        const line = [this.describeCall(), ':', end, took, why].join(' ');
        withLogId(() => this.log[level](line.trimEnd()), this.id);
    }

    logStatus(status: number, isRoutine = false): void {
        this.writeLine(levelOf(status, isRoutine), `http=${status}`);
    }

    logClosed(): void {
        this.writeLine('info', 'closed');
    }
}
