import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import logger from '#core/logger.js';
import { Refused, send, type ExtraRoute } from '../http.js';
import { LoginRefused, type Grants } from './grants.js';
import { askPage, policyFor } from './page.js';

const FORM = 'application/x-www-form-urlencoded';
const LONGEST_FORM = 16 * 1024;

export interface Share {
    app: string;
    address: string;
    grants: Grants;
    canWrite: boolean;
}

const registration = z.object({
    client_name: z.unknown(), redirect_uris: z.unknown()
});

const typed = z.object({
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
        if (size > LONGEST_FORM) {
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
    fieldsOf(new URLSearchParams(await bodyOf(req, FORM)));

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

export function makeOAuthRoute(share: Share): ExtraRoute {
    const { app, grants, canWrite } = share;
    const resource = z.string().refine(asked =>
        asked === `${share.address}/mcp`).optional();
    const question = z.object({
        response_type: z.literal('code'),
        client_id: z.string(),
        redirect_uri: z.string(),
        code_challenge: z.string().regex(/^[\w-]{43}$/),
        code_challenge_method: z.literal('S256'),
        resource,
        state: z.string().max(4000).optional()
    });
    const exchange = z.discriminatedUnion('grant_type', [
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

    const describe: ExtraRoute = async (_req, res) => {
        send(res, 200, {
            issuer: share.address,
            authorization_endpoint: `${share.address}/authorize`,
            token_endpoint: `${share.address}/token`,
            registration_endpoint: `${share.address}/register`,
            response_types_supported: ['code'],
            grant_types_supported: ['authorization_code', 'refresh_token'],
            token_endpoint_auth_methods_supported: ['none'],
            code_challenge_methods_supported: ['S256'],
            authorization_response_iss_parameter_supported: true,
            scopes_supported: [...scopesOf(share), 'offline_access']
        });
        return true;
    };

    const register: ExtraRoute = async (req, res) => {
        const asked = registration.parse(
            JSON.parse(await bodyOf(req, 'application/json'))
        );
        const { id, client } = grants.register({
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
        return true;
    };

    const authorize: ExtraRoute = async (req, res, url) => {
        const asked = question.parse(fieldsOf(url.searchParams));
        const { name, redirects } = grants.clientOf(asked.client_id);
        const redirect = asked.redirect_uri;
        if (!redirects.includes(redirect)) {
            throw new LoginRefused('invalid_request', 'Another address');
        }
        const isAnswer = req.method === 'POST';
        if (isAnswer) {
            const { code: given, write } = typed.parse(await formOf(req));
            const code = grants.approve(given, {
                client: asked.client_id, redirect,
                challenge: asked.code_challenge,
                write: canWrite && write === 'on'
            });
            if (code) {
                const back = new URL(redirect);
                back.searchParams.set('code', code);
                back.searchParams.set('iss', share.address);
                if (asked.state !== undefined) {
                    back.searchParams.set('state', asked.state);
                }
                send(res, 303, undefined, { Location: back.href });
                return true;
            }
        }
        res.writeHead(isAnswer ? 403 : 200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': policyFor(redirect),
            'Referrer-Policy': 'same-origin',
            'X-Frame-Options': 'DENY'
        });
        res.end(askPage({
            app, client: name, redirect, canWrite, isWrong: isAnswer
        }));
        return true;
    };

    const token: ExtraRoute = async (req, res) => {
        const asked = exchange.parse(await formOf(req));
        grants.clientOf(asked.client_id);
        send(res, 200, asked.grant_type === 'refresh_token'
            ? grants.renew(asked.refresh_token, asked.client_id)
            : grants.exchange({
                code: asked.code, client: asked.client_id,
                redirect: asked.redirect_uri,
                verifier: asked.code_verifier
            }));
        return true;
    };

    const routes = new Map<string, ExtraRoute>([
        ['GET /.well-known/oauth-authorization-server', describe],
        ['POST /register', register],
        ['GET /authorize', authorize],
        ['POST /authorize', authorize],
        ['POST /token', token]
    ]);

    return async (req, res, url) => {
        const route = routes.get(`${req.method} ${url.pathname}`);
        if (!route) {
            return false;
        }
        try {
            return await route(req, res, url);
        } catch (err) {
            refuse(res, err);
            return true;
        }
    };
}
