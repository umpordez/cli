import type { Express, Request, Response } from 'express';
import express from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { tokenLimit } from '#apps-shared/middlewares/rate-limit.js';
import { buildHandler } from '#apps-shared/utils.js';
import { ForbiddenError, ValidationError } from '#core/errors.js';
import {
    exchangeGoogleCode,
    verifyGoogleIdToken
} from '#core/google-sign-in.js';
import logger from '#core/logger.js';
import { challengeField } from '#core/models/oauth.js';
import { answerSignIn } from '../session.js';

const router = express.Router();

const APP_CODE_TTL_MS = 60 * 1000;

function googleConfig() {
    const clientId = process.env.GOOGLE_WEB_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_WEB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
        throw new ValidationError('googleNotConfigured');
    }
    return {
        clientId,
        clientSecret,
        redirectUri: process.env.GOOGLE_REDIRECT_URI
            ?? 'http://localhost:{{API_PORT}}/api/auth/google/callback',
        mobileScheme: process.env.MOBILE_SCHEME ?? '{{MOBILE_SCHEME}}'
    };
}

const googleAppQuery = z.object({ challenge: challengeField });

async function handleGoogleAppRedirect(
    req: Request,
    res: Response
): Promise<void> {
    const { challenge } = googleAppQuery.parse(req.query);
    const { clientId, redirectUri } = googleConfig();

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state: req.context.oauth.signState({ challenge }),
        prompt: 'select_account'
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

const googleCallbackQuery = z.object({
    code: z.string().min(1).max(2048),
    state: z.string().min(1).max(2048)
});

async function handleGoogleCallback(
    req: Request,
    res: Response
): Promise<void> {
    const { code, state } = googleCallbackQuery.parse(req.query);
    const { clientId, clientSecret, redirectUri, mobileScheme } =
        googleConfig();

    let challenge: string;
    try {
        ({ challenge } = req.context.oauth.readState(state));
    } catch (err) {
        logger.warn('{auth} google callback with a state we did not sign', err);
        throw new ForbiddenError('googleFailed');
    }

    let verified;
    try {
        const exchanged = await exchangeGoogleCode({
            code,
            clientId,
            clientSecret,
            redirectUri
        });
        verified = await verifyGoogleIdToken(exchanged.id_token, clientId);
    } catch (err) {
        logger.error('{auth} google sign-in failed', err);
        const message = encodeURIComponent(
            req.context.t('errors.googleFailed')
        );
        res.redirect(`${mobileScheme}://auth?error=${message}`);
        return;
    }

    const user = await req.context.oauth.findOrCreateUser({
        provider: 'google',
        providerUserId: verified.sub,
        email: verified.email,
        name: verified.name ?? null,
        avatarUrl: verified.picture ?? null
    });

    const appCode = await req.context.oauth.issueCode(
        'google-app',
        APP_CODE_TTL_MS,
        { userId: user.id, challenge }
    );
    res.redirect(`${mobileScheme}://auth?code=${appCode}`);
}

const googleExchangeSchema = z.object({
    code: z.string().regex(/^[0-9a-f]{64}$/),
    verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/)
});

async function handleGoogleExchange(
    req: Request,
    res: Response
): Promise<void> {
    const { code, verifier } = googleExchangeSchema.parse(req.body);

    const row = await req.context.oauth.useCode(code, 'google-app');
    const challenge = createHash('sha256').update(verifier)
        .digest('base64url');
    if (!row?.user_id || row.challenge !== challenge) {
        throw new ForbiddenError('googleFailed');
    }

    await answerSignIn(req, res, row.user_id);
}

router.get(
    '/auth/google/app',
    tokenLimit,
    buildHandler(handleGoogleAppRedirect)
);
router.post(
    '/auth/google/exchange',
    tokenLimit,
    buildHandler(handleGoogleExchange)
);
router.get(
    '/auth/google/callback',
    tokenLimit,
    buildHandler(handleGoogleCallback)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
