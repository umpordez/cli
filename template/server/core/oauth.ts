import crypto from 'node:crypto';
import { z } from 'zod';

const jwk = z.looseObject({
    kid: z.string(),
    kty: z.literal('RSA'),
    n: z.string(),
    e: z.string()
});

const jwks = z.object({ keys: z.array(jwk).min(1) });

type Jwk = z.infer<typeof jwk>;

const jwtHeader = z.object({
    alg: z.literal('RS256'),
    kid: z.string()
});

const jwtPayload = z.looseObject({
    iss: z.string(),
    sub: z.string().min(1),
    aud: z.union([z.string(), z.array(z.string())]),
    exp: z.number(),
    email: z.string().optional(),
    email_verified: z.union([z.boolean(), z.string()]).optional(),
    nonce: z.string().optional(),
    name: z.string().optional(),
    picture: z.string().optional()
});

type JwtPayload = z.infer<typeof jwtPayload>;

const failedAnswer = z.object({ error: z.string() });

const FETCH_TIMEOUT_MS = 5000;
const JWKS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const _jwksCache = new Map<string, { keys: Jwk[]; expiresAt: number }>();

export type FetchJson = (url: string, init?: RequestInit) => Promise<unknown>;

export async function fetchJson(
    url: string,
    init?: RequestInit
): Promise<unknown> {
    const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    const body: unknown = await res.json();
    if (!res.ok) {
        const failed = failedAnswer.safeParse(body);
        throw new Error(
            `${url} answered ${res.status}`
            + (failed.success ? `: ${failed.data.error}` : '')
        );
    }
    return body;
}

async function loadJwks(url: string, read: FetchJson): Promise<Jwk[]> {
    const { keys } = jwks.parse(await read(url));
    _jwksCache.set(url, {
        keys,
        expiresAt: Date.now() + JWKS_CACHE_TTL_MS
    });
    return keys;
}

export async function signingKey(
    url: string,
    kid: string,
    read: FetchJson = fetchJson
): Promise<Jwk> {
    const cached = _jwksCache.get(url);
    const isFresh = !!cached && cached.expiresAt > Date.now();
    const known = isFresh
        ? cached.keys.find(key => key.kid === kid)
        : undefined;
    if (known) {
        return known;
    }

    const key = (await loadJwks(url, read)).find(k => k.kid === kid);
    if (!key) {
        throw new Error('Signing key not found');
    }
    return key;
}

function decodePart(part: string): unknown {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

export async function verifyIdToken(
    idToken: string,
    jwksUrl: string,
    issuers: string[],
    audience: string
): Promise<JwtPayload> {
    const [headerB64, payloadB64, signatureB64, ...rest] = idToken.split('.');
    if (!headerB64 || !payloadB64 || !signatureB64 || rest.length) {
        throw new Error('Malformed id_token');
    }

    const header = jwtHeader.parse(decodePart(headerB64));
    const payload = jwtPayload.parse(decodePart(payloadB64));

    const key = await signingKey(jwksUrl, header.kid);
    const isSigned = crypto.verify(
        'RSA-SHA256',
        Buffer.from(`${headerB64}.${payloadB64}`),
        crypto.createPublicKey({ key, format: 'jwk' }),
        Buffer.from(signatureB64, 'base64url')
    );
    if (!isSigned) {
        throw new Error('Invalid signature');
    }

    const audiences = [payload.aud].flat();
    if (!issuers.includes(payload.iss)) {
        throw new Error(`Bad issuer: ${payload.iss}`);
    }
    if (!audiences.includes(audience)) {
        throw new Error(`Bad audience: ${audiences.join(', ')}`);
    }
    if (payload.exp * 1000 < Date.now()) {
        throw new Error('Token expired');
    }

    return payload;
}

export function verifiedEmail(payload: JwtPayload): string | undefined {
    const isVerified = payload.email_verified === true
        || payload.email_verified === 'true';
    return isVerified ? payload.email : undefined;
}
