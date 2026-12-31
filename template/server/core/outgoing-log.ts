import { subscribe } from 'node:diagnostics_channel';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { redactPath } from './redact.js';
import { BaseLogger } from './base-logger.js';

interface FetchRequest {
    origin: string | URL;
    path: string;
    method: string;
}

interface FetchMessage {
    request: FetchRequest;
    response: { statusCode: number };
    error: Error;
}

interface HttpMessage {
    request: ClientRequest;
    response: IncomingMessage;
    error: Error;
}

class OutgoingLogger extends BaseLogger {
    private readonly isRoutine: boolean;

    constructor(method: string, host: string, url: string) {
        const [path = '/'] = url.split('?', 1);
        super(`{out} ${method} ${host}${redactPath(path)}`);
        this.isRoutine = method === 'GET' && path === '/health';
    }

    override logStatus(status: number): void {
        super.logStatus(status, this.isRoutine);
    }

    logError(error: Error): void {
        if (error.name === 'AbortError') {
            this.logClosed();
            return;
        }
        this.writeLine('error', 'failed', error.message);
    }
}

class OutgoingLog {
    private readonly loggers = new WeakMap<object, OutgoingLogger>();

    start(): void {
        this.followFetch();
        this.followHttp();
    }

    private followFetch(): void {
        subscribe('undici:request:create', message => {
            const { request } = message as FetchMessage;
            const { method, origin, path } = request;
            this.loggers.set(request, new OutgoingLogger(
                method, new URL(origin).host, path
            ));
        });
        subscribe('undici:request:headers', message => {
            const { request, response } = message as FetchMessage;
            this.takeLogger(request)?.logStatus(response.statusCode);
        });
        subscribe('undici:request:error', message => {
            const { request, error } = message as FetchMessage;
            this.takeLogger(request)?.logError(error);
        });
    }

    private followHttp(): void {
        subscribe('http.client.request.created', message => {
            const { request } = message as HttpMessage;
            const host = String(request.getHeader('host') ?? request.host);
            this.loggers.set(request, new OutgoingLogger(
                request.method, host, request.path
            ));
        });
        subscribe('http.client.response.finish', message => {
            const { request, response } = message as HttpMessage;
            this.takeLogger(request)?.logStatus(response.statusCode ?? 0);
        });
        subscribe('http.client.request.error', message => {
            const { request, error } = message as HttpMessage;
            this.takeLogger(request)?.logError(error);
        });
    }

    private takeLogger(request: object): OutgoingLogger | undefined {
        const logger = this.loggers.get(request);
        this.loggers.delete(request);
        return logger;
    }
}

let outgoing: OutgoingLog | undefined;

export function logOutgoing(): void {
    if (outgoing) {
        return;
    }
    outgoing = new OutgoingLog();
    outgoing.start();
}
