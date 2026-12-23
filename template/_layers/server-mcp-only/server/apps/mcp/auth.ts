import { createHash, timingSafeEqual } from 'node:crypto';
import {
    discoverAuthorizationServerMetadata
} from '@modelcontextprotocol/client';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { z } from 'zod';
import logger from '#core/logger.js';
import { METADATA_PATH, type Auth } from './runtime/http.js';

export interface OAuth {
    issuer: string;
    audience: string;
}

const digest = (text: string): Buffer =>
    createHash('sha256').update(text).digest();

export function sameToken(given: string, expected: string): boolean {
    return timingSafeEqual(digest(given), digest(expected));
}

export function tokenAuth(expected: string): Auth {
    return {
        challenge: 'Bearer',
        allows: async given => sameToken(given, expected)
    };
}

async function keysOf(
    issuer: string
): Promise<ReturnType<typeof createRemoteJWKSet>> {
    const found = await discoverAuthorizationServerMetadata(issuer);
    const jwks = z.url().safeParse(found?.jwks_uri);
    if (!jwks.success) {
        throw new Error(`${issuer} publishes no jwks_uri to check tokens with`);
    }
    return createRemoteJWKSet(new URL(jwks.data));
}

export function metadataUrl(audience: string): string {
    const { origin, pathname } = new URL(audience);
    return `${origin}${METADATA_PATH}${pathname === '/' ? '' : pathname}`;
}

export function oauthAuth({ issuer, audience }: OAuth): Auth {
    let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

    return {
        challenge: 'Bearer error="invalid_token", '
            + `resource_metadata="${metadataUrl(audience)}"`,
        metadata: {
            resource: audience,
            authorization_servers: [issuer],
            bearer_methods_supported: ['header']
        },
        allows: async token => {
            keys ??= await keysOf(issuer);
            try {
                await jwtVerify(token, keys, {
                    issuer, audience, requiredClaims: ['exp']
                });
                return true;
            } catch (err) {
                if (!(err instanceof errors.JOSEError)) {
                    throw err;
                }
                logger.warn(`[mcp] a token was refused: ${err.code}`);
                return false;
            }
        }
    };
}
