import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Config } from './config.js';
import { LOOPBACK, makeHttpHandler } from './protocol/http.js';
import type { Mcp } from './protocol/server.js';

const REQUEST_TIMEOUT = 30_000;

export function makeHttpServer(
    mcp: Mcp, name: string, config: Config
): http.Server {
    const server = http.createServer(makeHttpHandler(mcp, {
        name,
        hosts: [...LOOPBACK, ...config.allowedHosts],
        origins: config.allowedOrigins,
        token: config.token,
        maxBodyBytes: config.maxBodyBytes
    }));
    server.requestTimeout = REQUEST_TIMEOUT;
    server.headersTimeout = REQUEST_TIMEOUT;
    return server;
}

export async function listen(
    server: http.Server, host: string, port: number
): Promise<number> {
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, resolve);
    });
    return (server.address() as AddressInfo).port;
}
