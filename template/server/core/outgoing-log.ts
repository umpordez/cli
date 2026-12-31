import { subscribe } from 'node:diagnostics_channel';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { redactPath } from './redact.js';
import { LoggedCall } from './request-log.js';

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

class OutgoingCall extends LoggedCall {
    private readonly isRoutine: boolean;

    constructor(method: string, host: string, url: string) {
        const [path = '/'] = url.split('?', 1);
        super(`{out} ${method} ${host}${redactPath(path)}`);
        this.isRoutine = method === 'GET' && path === '/health';
    }

    override answer(status: number): void {
        super.answer(status, this.isRoutine);
    }

    fail(error: Error): void {
        if (error.name === 'AbortError') {
            this.close();
            return;
        }
        this.write('error', 'failed', error.message);
    }
}

class OutgoingLog {
    private readonly calls = new WeakMap<object, OutgoingCall>();

    start(): void {
        this.followFetch();
        this.followHttp();
    }

    private followFetch(): void {
        subscribe('undici:request:create', message => {
            const { request } = message as FetchMessage;
            const { method, origin, path } = request;
            this.calls.set(request, new OutgoingCall(
                method, new URL(origin).host, path
            ));
        });
        subscribe('undici:request:headers', message => {
            const { request, response } = message as FetchMessage;
            this.take(request)?.answer(response.statusCode);
        });
        subscribe('undici:request:error', message => {
            const { request, error } = message as FetchMessage;
            this.take(request)?.fail(error);
        });
    }

    private followHttp(): void {
        subscribe('http.client.request.created', message => {
            const { request } = message as HttpMessage;
            const host = String(request.getHeader('host') ?? request.host);
            this.calls.set(request, new OutgoingCall(
                request.method, host, request.path
            ));
        });
        subscribe('http.client.response.finish', message => {
            const { request, response } = message as HttpMessage;
            this.take(request)?.answer(response.statusCode ?? 0);
        });
        subscribe('http.client.request.error', message => {
            const { request, error } = message as HttpMessage;
            this.take(request)?.fail(error);
        });
    }

    private take(request: object): OutgoingCall | undefined {
        const call = this.calls.get(request);
        this.calls.delete(request);
        return call;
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
