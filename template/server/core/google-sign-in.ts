import { z } from 'zod';
import { fetchJson, verifiedEmail, verifyIdToken } from './oauth.js';

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_ISSUERS = [
    'https://accounts.google.com',
    'accounts.google.com'
];

const googleTokens = z.object({ id_token: z.string().min(1) });

export interface VerifiedGoogleToken {
    sub: string;
    email: string;
    name?: string | undefined;
    picture?: string | undefined;
}

export async function verifyGoogleIdToken(
    idToken: string,
    audience: string
): Promise<VerifiedGoogleToken> {
    const payload = await verifyIdToken(
        idToken,
        GOOGLE_JWKS_URL,
        GOOGLE_ISSUERS,
        audience
    );
    const email = verifiedEmail(payload);
    if (!email) {
        throw new Error('Google email missing or not verified');
    }
    return {
        sub: payload.sub,
        email,
        name: payload.name,
        picture: payload.picture
    };
}

export async function exchangeGoogleCode(args: {
    code: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
}): Promise<{ id_token: string }> {
    return googleTokens.parse(await fetchJson(GOOGLE_TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({
            code: args.code,
            client_id: args.clientId,
            client_secret: args.clientSecret,
            redirect_uri: args.redirectUri,
            grant_type: 'authorization_code'
        })
    }));
}
