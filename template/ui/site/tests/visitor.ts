import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after } from 'node:test';
import createApp from '../create-app.js';

export class Visitor {
    private constructor(
        private readonly server: Server,
        private readonly headers: Record<string, string>
    ) {}

    static async arrive(): Promise<Visitor> {
        const server = createApp().listen(0);
        await new Promise(resolve => server.once('listening', resolve));
        after(() => server.close());
        return new Visitor(server, {});
    }

    with(headers: Record<string, string>): Visitor {
        return new Visitor(this.server, { ...this.headers, ...headers });
    }

    open(path: string): Promise<Response> {
        const { port } = this.server.address() as AddressInfo;
        return fetch(`http://localhost:${port}${path}`, {
            headers: { 'Accept-Language': '*', ...this.headers },
            redirect: 'manual'
        });
    }

    async read(path: string): Promise<string> {
        return (await this.open(path)).text();
    }
}
