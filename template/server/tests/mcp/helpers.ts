import type { TestContext } from 'node:test';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import {
    Client,
    StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import createApp from '#root/apps/mcp/create-app.js';
import Context from '#core/context.js';

export async function makeToken(
    userId: string, canWrite = false
): Promise<string> {
    const { token } = await new Context().mcpToken.create(userId, {
        name: 'Test', days: 30, canWrite
    });
    return token;
}

export async function connect(
    t: TestContext, token: string
): Promise<Client> {
    const server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const client = new Client({ name: 'test', version: '1.0.0' });
    t.after(async () => {
        await client.close();
        server.close();
        server.closeAllConnections();
    });
    await client.connect(new StreamableHTTPClientTransport(
        new URL(`http://127.0.0.1:${port}/mcp`),
        { requestInit: { headers: { Authorization: `Bearer ${token}` } } }
    ));
    return client;
}
