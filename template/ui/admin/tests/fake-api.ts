import { mock } from 'node:test';
import { API_BASE_URL } from '@/lib/config';

interface Answer {
    status?: number;
    body?: unknown;
}

interface Call {
    route: string;
    query: Record<string, string>;
    headers: Headers;
    body: BodyInit | null | undefined;
}

type Reply = Answer | ((call: Call) => Answer);

export class FakeApi {
    readonly calls: Call[] = [];
    private readonly replies = new Map<string, Reply>();

    constructor() {
        mock.method(globalThis, 'fetch', async (
            url: string,
            { method = 'GET', headers, body }: RequestInit = {}
        ) => {
            const { pathname, searchParams } = new URL(url, API_BASE_URL);
            const call = {
                route: `${method} ${pathname.replace('/api/', '')}`,
                query: Object.fromEntries(searchParams),
                headers: new Headers(headers),
                body
            };
            this.calls.push(call);
            return this.answer(call);
        });
    }

    on(route: string, reply: Reply): this {
        this.replies.set(route, reply);
        return this;
    }

    count(route: string): number {
        return this.calls.filter(call => call.route === route).length;
    }

    private answer(call: Call): Response {
        const reply = this.replies.get(call.route)
            ?? { status: 404, body: { ok: false, message: call.route } };
        const { status = 200, body = { ok: true } } =
            typeof reply === 'function' ? reply(call) : reply;
        return Response.json(body, { status });
    }
}
