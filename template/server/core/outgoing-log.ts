import { AsyncLocalStorage } from 'node:async_hooks';
import { subscribe } from 'node:diagnostics_channel';
import type { ClientRequest, IncomingMessage } from 'node:http';
import logger from './logger.js';
import { redactPath } from './redact.js';
import { logCall } from './request-log.js';

interface FetchRequest {
    origin: string | URL;
    path: string;
    method: string;
}

type LogEnd = (end: { status?: number; error?: Error }) => void;

const waiting = new WeakMap<object, LogEnd>();

function begin(
    request: object, method: string, host: string, url: string
): void {
    const started = Date.now();
    const [path = '/'] = url.split('?', 1);
    const call = `{out} ${method} ${host}${redactPath(path)}`;

    waiting.set(request, AsyncLocalStorage.bind(({ status, error }) => {
        if (error && error.name !== 'AbortError') {
            logger.error(
                `${call} : failed ${Date.now() - started}ms ${error.message}`
            );
            return;
        }
        logCall({
            call, started, status,
            isRoutine: method === 'GET' && path === '/health'
        });
    }));
}

function finish(request: object, end: Parameters<LogEnd>[0]): void {
    waiting.get(request)?.(end);
    waiting.delete(request);
}

function followFetch(): void {
    subscribe('undici:request:create', message => {
        const { request } = message as { request: FetchRequest };
        const { host } = new URL(request.origin);
        begin(request, request.method, host, request.path);
    });
    subscribe('undici:request:headers', message => {
        const { request, response } = message as {
            request: FetchRequest; response: { statusCode: number };
        };
        finish(request, { status: response.statusCode });
    });
    subscribe('undici:request:error', message => {
        const { request, error } = message as {
            request: FetchRequest; error: Error;
        };
        finish(request, { error });
    });
}

function followHttp(): void {
    subscribe('http.client.request.created', message => {
        const { request } = message as { request: ClientRequest };
        const host = String(request.getHeader('host') ?? request.host);
        begin(request, request.method, host, request.path);
    });
    subscribe('http.client.response.finish', message => {
        const { request, response } = message as {
            request: ClientRequest; response: IncomingMessage;
        };
        finish(request, { status: response.statusCode ?? 0 });
    });
    subscribe('http.client.request.error', message => {
        const { request, error } = message as {
            request: ClientRequest; error: Error;
        };
        finish(request, { error });
    });
}

let isLogging = false;

export function logOutgoing(): void {
    if (isLogging) {
        return;
    }
    isLogging = true;
    followFetch();
    followHttp();
}
