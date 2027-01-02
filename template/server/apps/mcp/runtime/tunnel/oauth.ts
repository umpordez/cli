import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import logger from '#core/logger.js';
import { Refused, send } from '../http.js';
import { LoginRefused, type Grants } from './grants.js';
import { renderLoginPage, policyFor } from './page.js';

const FORM_TYPE = 'application/x-www-form-urlencoded';
const MAX_FORM_BYTES = 16 * 1024;

export interface Share {
    app: string;
    address: string;
    grants: Grants;
    canWrite: boolean;
}

const registration = z.object({
    client_name: z.unknown(), redirect_uris: z.unknown()
});

const loginForm = z.object({
    code: z.string().max(40), write: z.literal('on').optional()
});

async function bodyOf(req: IncomingMessage, type: string): Promise<string> {
    const [given = ''] = (req.headers['content-type'] ?? '').split(';');
    if (given.trim().toLowerCase() !== type) {
        throw new Refused(415, 'invalid', `The body must be ${type}`);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    const parts: AsyncIterable<Buffer> =
        req.iterator({ destroyOnReturn: false });
    for await (const part of parts) {
        size += part.length;
        if (size > MAX_FORM_BYTES) {
            throw new Refused(413, 'invalid', 'The body is too long', {
                Connection: 'close'
            });
        }
        chunks.push(part);
    }
    return Buffer.concat(chunks).toString('utf8');
}

function fieldsOf(params: URLSearchParams): Record<string, string> {
    const fields = Object.fromEntries(params);
    if (Object.keys(fields).length !== [...params].length) {
        throw new LoginRefused('invalid_request', 'A field came twice');
    }
    return fields;
}

const formOf = async (req: IncomingMessage) =>
    fieldsOf(new URLSearchParams(await bodyOf(req, FORM_TYPE)));

function refuse(res: ServerResponse, err: unknown): void {
    const isKnown = err instanceof LoginRefused;
    if (!isKnown && !(err instanceof z.ZodError)
        && !(err instanceof SyntaxError)) {
        throw err;
    }
    const code = isKnown ? err.code : 'invalid_request';
    logger.warn(`{tunnel} ${code}`);
    send(res, code === 'invalid_client' ? 401 : 400, {
        error: code,
        error_description: isKnown
            ? err.message
            : 'Something is missing or wrong in the request'
    });
}

export const scopesOf = ({ canWrite }: Share): string[] =>
    canWrite ? ['read', 'write'] : ['read'];

const questionFor = (resource: z.ZodType<string | undefined>) => z.object({
    response_type: z.literal('code'),
    client_id: z.string(),
    redirect_uri: z.string(),
    code_challenge: z.string().regex(/^[\w-]{43}$/),
    code_challenge_method: z.literal('S256'),
    resource,
    state: z.string().max(4000).optional()
});

const exchangeFor = (resource: z.ZodType<string | undefined>) =>
    z.discriminatedUnion('grant_type', [
        z.object({
            grant_type: z.literal('authorization_code'),
            code: z.string(),
            client_id: z.string(),
            redirect_uri: z.string(),
            code_verifier: z.string().regex(/^[\w.~-]{43,128}$/),
            resource
        }),
        z.object({
            grant_type: z.literal('refresh_token'),
            refresh_token: z.string(),
            client_id: z.string(),
            resource
        })
    ]);

type Question = z.infer<ReturnType<typeof questionFor>>;

type Route = (
    req: IncomingMessage, res: ServerResponse, url: URL
) => Promise<void>;

export class OAuthRoutes {
    private readonly questionSchema: ReturnType<typeof questionFor>;
    private readonly exchangeSchema: ReturnType<typeof exchangeFor>;
    private readonly routes: Map<string, Route>;

    constructor(private readonly share: Share) {
        const resource = z.string()
            .refine(asked => asked === `${share.address}/mcp`).optional();
        this.questionSchema = questionFor(resource);
        this.exchangeSchema = exchangeFor(resource);
        this.routes = new Map<string, Route>([
            [
                'GET /.well-known/oauth-authorization-server',
                async (_req, res) => this.sendMetadata(res)
            ],
            ['POST /register', (req, res) => this.registerClient(req, res)],
            ['GET /authorize', async (_req, res, url) =>
                this.showLogin(res, url)],
            ['POST /authorize', (req, res, url) =>
                this.authorize(req, res, url)],
            ['POST /token', (req, res) => this.giveTokens(req, res)]
        ]);
    }

    async answerRequest(
        req: IncomingMessage, res: ServerResponse, url: URL
    ): Promise<boolean> {
        const route = this.routes.get(`${req.method} ${url.pathname}`);
        if (!route) {
            return false;
        }
        try {
            await route(req, res, url);
        } catch (err) {
            refuse(res, err);
        }
        return true;
    }

    private sendMetadata(res: ServerResponse): void {
        const { address } = this.share;
        send(res, 200, {
            issuer: address,
            authorization_endpoint: `${address}/authorize`,
            token_endpoint: `${address}/token`,
            registration_endpoint: `${address}/register`,
            response_types_supported: ['code'],
            grant_types_supported: ['authorization_code', 'refresh_token'],
            token_endpoint_auth_methods_supported: ['none'],
            code_challenge_methods_supported: ['S256'],
            authorization_response_iss_parameter_supported: true,
            scopes_supported: [...scopesOf(this.share), 'offline_access']
        });
    }

    private async registerClient(
        req: IncomingMessage, res: ServerResponse
    ): Promise<void> {
        const asked = registration.parse(
            JSON.parse(await bodyOf(req, 'application/json'))
        );
        const { id, client } = this.share.grants.register({
            name: asked.client_name, redirects: asked.redirect_uris
        });
        send(res, 201, {
            client_id: id,
            client_id_issued_at: Math.floor(Date.now() / 1000),
            client_name: client.name,
            redirect_uris: client.redirects,
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
            token_endpoint_auth_method: 'none'
        });
    }

    private readQuestion(url: URL): { asked: Question; name: string } {
        const asked = this.questionSchema.parse(fieldsOf(url.searchParams));
        const { name, redirects } =
            this.share.grants.clientOf(asked.client_id);
        if (!redirects.includes(asked.redirect_uri)) {
            throw new LoginRefused('invalid_request', 'Another address');
        }
        return { asked, name };
    }

    private showLogin(res: ServerResponse, url: URL, isWrong = false): void {
        const { asked, name } = this.readQuestion(url);
        const { app, canWrite } = this.share;
        const redirect = asked.redirect_uri;
        res.writeHead(isWrong ? 403 : 200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': policyFor(redirect),
            'Referrer-Policy': 'same-origin',
            'X-Frame-Options': 'DENY'
        });
        res.end(renderLoginPage({
            app, client: name, redirect, canWrite, isWrong
        }));
    }

    private async authorize(
        req: IncomingMessage, res: ServerResponse, url: URL
    ): Promise<void> {
        const { asked } = this.readQuestion(url);
        const { grants, canWrite } = this.share;
        const { code: given, write } = loginForm.parse(await formOf(req));
        const code = grants.approve(given, {
            client: asked.client_id, redirect: asked.redirect_uri,
            challenge: asked.code_challenge,
            write: canWrite && write === 'on'
        });
        if (!code) {
            this.showLogin(res, url, true);
            return;
        }
        send(res, 303, undefined, {
            Location: this.redirectUrlFor(asked, code)
        });
    }

    private redirectUrlFor(
        { redirect_uri: redirect, state }: Question, code: string
    ): string {
        const back = new URL(redirect);
        back.searchParams.set('code', code);
        back.searchParams.set('iss', this.share.address);
        if (state !== undefined) {
            back.searchParams.set('state', state);
        }
        return back.href;
    }

    private async giveTokens(
        req: IncomingMessage, res: ServerResponse
    ): Promise<void> {
        const { grants } = this.share;
        const asked = this.exchangeSchema.parse(await formOf(req));
        grants.clientOf(asked.client_id);
        send(res, 200, asked.grant_type === 'refresh_token'
            ? grants.renew(asked.refresh_token, asked.client_id)
            : grants.exchange({
                code: asked.code, client: asked.client_id,
                redirect: asked.redirect_uri,
                verifier: asked.code_verifier
            }));
    }
}
