import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after } from 'node:test';

const BUCKET = 'test-bucket';

function notFound(res: http.ServerResponse): void {
    res.writeHead(404, { 'Content-Type': 'application/xml' });
    res.end('<Error><Code>NoSuchKey</Code></Error>');
}

class FakeStorage {
    readonly files = new Map<string, Buffer>();

    private readonly server = http.createServer((req, res) => {
        this.answer(req, res).catch(err => res.destroy(err));
    });

    async start(): Promise<void> {
        await new Promise<void>(resolve => {
            this.server.listen(0, '127.0.0.1', resolve);
        });
        const { port } = this.server.address() as AddressInfo;
        Object.assign(process.env, {
            AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${port}`,
            AWS_ACCESS_KEY_ID: 'test-key',
            AWS_SECRET_ACCESS_KEY: 'test-secret',
            S3_BUCKET: BUCKET
        });
    }

    stop(): void {
        this.server.close();
        this.server.closeAllConnections();
    }

    keys(): string[] {
        return [...this.files.keys()];
    }

    private async answer(
        req: http.IncomingMessage,
        res: http.ServerResponse
    ): Promise<void> {
        const { pathname } = new URL(req.url ?? '/', 'http://storage');
        const key = this.keyOf(pathname);
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
            chunks.push(chunk as Buffer);
        }
        const body = Buffer.concat(chunks);

        if (req.method === 'DELETE') {
            this.files.delete(key);
            res.writeHead(204).end();
            return;
        }
        if (req.method === 'PUT') {
            this.save(req, res, key, body);
            return;
        }
        const file = this.files.get(key);
        if (!file) {
            notFound(res);
            return;
        }
        res.writeHead(200, {
            'Content-Length': file.length,
            'Last-Modified': 'Thu, 01 Jan 2026 00:00:00 GMT'
        });
        res.end(req.method === 'HEAD' ? undefined : file);
    }

    private save(
        req: http.IncomingMessage,
        res: http.ServerResponse,
        key: string,
        body: Buffer
    ): void {
        const source = req.headers['x-amz-copy-source'];
        if (typeof source !== 'string') {
            this.files.set(key, body);
            res.writeHead(200, { ETag: '"fake"' }).end();
            return;
        }
        const copied = this.files.get(this.keyOf(`/${source}`));
        if (!copied) {
            notFound(res);
            return;
        }
        this.files.set(key, copied);
        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end('<CopyObjectResult><ETag>"fake"</ETag></CopyObjectResult>');
    }

    private keyOf(pathname: string): string {
        return decodeURIComponent(pathname).slice(`/${BUCKET}/`.length);
    }
}

export async function startStorage(): Promise<FakeStorage> {
    const storage = new FakeStorage();
    await storage.start();
    after(() => storage.stop());
    return storage;
}
