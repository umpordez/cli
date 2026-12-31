import { verifiedEmail, verifyIdToken } from './oauth.js';

const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';
const APPLE_ISSUER = 'https://appleid.apple.com';

export interface VerifiedAppleToken {
    sub: string;
    email?: string | undefined;
    nonce?: string | undefined;
}

export async function verifyAppleIdToken(
    idToken: string,
    audience: string
): Promise<VerifiedAppleToken> {
    const payload = await verifyIdToken(
        idToken,
        APPLE_JWKS_URL,
        [APPLE_ISSUER],
        audience
    );
    return {
        sub: payload.sub,
        email: verifiedEmail(payload),
        nonce: payload.nonce
    };
}
