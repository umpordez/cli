import type { ServerResponse } from 'node:http';
import logger, {
    logId, newLogId, withLogId, type Logger
} from './logger.js';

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

export class LoggedCall {
    private readonly started = Date.now();

    constructor(
        private readonly name: string,
        protected readonly id = logId() ?? newLogId(),
        private readonly log: Logger = logger
    ) {}

    protected describe(): string {
        return this.name;
    }

    protected write(level: Level, end: string, why = ''): void {
        const took = `${Date.now() - this.started}ms`;
        const line = [this.describe(), ':', end, took, why].join(' ');
        withLogId(() => this.log[level](line.trimEnd()), this.id);
    }

    answer(status: number, isRoutine = false): void {
        this.write(levelOf(status, isRoutine), `http=${status}`);
    }

    close(): void {
        this.write('info', 'closed');
    }
}

export class RequestCall extends LoggedCall {
    constructor(
        private readonly res: ServerResponse,
        name: string,
        private readonly isRoutine = false
    ) {
        super(name, newLogId());
    }

    run(handle: () => void): void {
        this.res.setHeader('X-Request-Id', this.id);
        this.res.on('close', () => this.end());
        withLogId(handle, this.id);
    }

    private end(): void {
        if (!this.res.writableFinished) {
            this.close();
            return;
        }
        this.answer(this.res.statusCode, this.isRoutine);
    }
}
