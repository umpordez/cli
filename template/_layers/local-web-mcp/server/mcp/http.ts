import { randomUUID } from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import { HttpError } from '../errors.js';
import { handleError, makeApp, notFound } from '../http.js';
import { VERSIONS, type Mcp } from './server.js';

/** What `/health` says, so nobody takes another program for it. */
export const NAME = '{{PROJECT_SLUG}}-mcp';

const HERE = ['localhost', '127.0.0.1'];
// It is on this computer: one that takes longer is not answering.
const TIMEOUT = 1500;

/**
 * A page of another site, open in the browser of this computer, could
 * post here. The browser says where a request comes from, and only a
 * page of this computer gets in. An AI app is not a page and sends none.
 */
const fromHere: RequestHandler = (req, _res, next) => {
    const origin = req.get('Origin');
    if (origin && !HERE.includes(URL.parse(origin)?.hostname ?? '')) {
        throw new HttpError('forbidden', 403);
    }
    next();
};

/**
 * MCP for the AI apps that connect to an address ("Streamable HTTP"):
 * each message is a POST to /mcp, answered with JSON. Nothing is kept
 * between two of them, so it has no stream to open and no session to
 * end. Like the site, it checks the `Host` header: see makeApp().
 */
export function makeMcpHttp(mcp: Mcp): Express {
    const app = makeApp();
    app.use(fromHere);

    app.get('/health', (_req, res) => {
        res.json({ ok: true, app: NAME });
    });

    app.post('/mcp', async (req, res) => {
        const version = req.get('MCP-Protocol-Version');
        if (version && !VERSIONS.includes(version)) {
            throw new HttpError('invalid', 400, `MCP ${version} is unknown`);
        }
        // The id is only a name for who asks, given on the first
        // message: with it a call can be cancelled by who made it.
        const isFirst = req.body?.method === 'initialize';
        const client = isFirst
            ? randomUUID()
            : req.get('Mcp-Session-Id') ?? '';
        const reply = await mcp.receive(req.body, client);
        if (!reply) {
            res.status(202).end();
            return;
        }
        if (isFirst) {
            res.set('Mcp-Session-Id', client);
        }
        res.json(reply);
    });

    // GET would open a stream and DELETE end a session: there is neither.
    app.all('/mcp', (_req, res) => {
        res.set('Allow', 'POST').status(405)
            .json({ ok: false, code: 'invalid', detail: 'Only POST' });
    });

    app.use(notFound);
    app.use(handleError('mcp'));
    return app;
}

/**
 * Whether `{{PROJECT_SLUG}} mcp --http` answers on the port. Nobody
 * there is an answer too, not an error: it is started only by who
 * wants it.
 */
export async function isMcpUp(port: number): Promise<boolean> {
    const answer = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(TIMEOUT)
    }).then(response => response.json()).catch(() => null);
    return (answer as { app?: string } | null)?.app === NAME;
}
