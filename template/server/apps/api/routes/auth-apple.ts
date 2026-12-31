import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import { tokenLimit } from '#apps-shared/middlewares/rate-limit.js';
import { buildHandler } from '#apps-shared/utils.js';
import { verifyAppleIdToken } from '#core/apple-sign-in.js';
import { ForbiddenError, ValidationError } from '#core/errors.js';
import logger from '#core/logger.js';
import { answerSignIn } from '../session.js';

const router = express.Router();

const APPLE_NONCE_TTL_MS = 10 * 60 * 1000;

const appleMobileSchema = z.object({
    id_token: z.string().min(10).max(4096),
    firstName: z.string().max(255).nullable().optional(),
    lastName: z.string().max(255).nullable().optional()
});

async function handleAppleNonce(req: Request, res: Response): Promise<void> {
    const nonce = await req.context.oauth.issueCode(
        'apple-nonce',
        APPLE_NONCE_TTL_MS
    );
    res.json({ ok: true, nonce });
}

async function handleAppleMobile(
    req: Request,
    res: Response
): Promise<void> {
    const { id_token, firstName, lastName } = appleMobileSchema.parse(
        req.body
    );

    const audience = process.env.APPLE_BUNDLE_ID;
    if (!audience) {
        throw new ValidationError('appleNotConfigured');
    }

    let verified;
    try {
        verified = await verifyAppleIdToken(id_token, audience);
    } catch (err) {
        logger.error('{auth} apple id_token verification failed', err);
        throw new ForbiddenError('appleTokenInvalid');
    }

    const asked = verified.nonce
        && await req.context.oauth.useCode(verified.nonce, 'apple-nonce');
    if (!asked) {
        throw new ForbiddenError('appleTokenInvalid');
    }
    if (!verified.email) {
        throw new ValidationError('appleEmailMissing');
    }

    const fullName = [firstName, lastName]
        .filter(Boolean)
        .join(' ')
        .trim() || null;

    const user = await req.context.oauth.findOrCreateUser({
        provider: 'apple',
        providerUserId: verified.sub,
        email: verified.email,
        name: fullName
    });

    await answerSignIn(req, res, user.id);
}

router.post(
    '/auth/apple/mobile',
    tokenLimit,
    buildHandler(handleAppleMobile)
);
router.post(
    '/auth/apple/nonce',
    tokenLimit,
    buildHandler(handleAppleNonce)
);

export default function makeEndpoint(app: Express): void {
    app.use('/api', router);
}
