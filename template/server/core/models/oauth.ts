import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import logger from '#core/logger.js';
import { hashToken, normalizeEmail, toUser } from './auth.js';
import BaseModel from './base-model.js';
import type { OneTimeCodePurpose, OneTimeCodeRow, UserRow } from './rows.js';
import type { User } from '#shared/user.js';

const STATE_AUDIENCE = 'oauth-state';
const STATE_TTL_SECONDS = 10 * 60;

export const challengeField = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const statePayload = z.object({ challenge: challengeField });

interface OAuthProfile {
    provider: 'google' | 'apple';
    providerUserId: string;
    email: string;
    name?: string | null;
    avatarUrl?: string | null;
}

class OAuthModel extends BaseModel {
    private users() {
        return this.knex<UserRow>('users');
    }

    private codes() {
        return this.knex<OneTimeCodeRow>('one_time_codes');
    }

    async issueCode(
        purpose: OneTimeCodePurpose,
        ttlMs: number,
        bound: { userId?: string; challenge?: string } = {}
    ): Promise<string> {
        const code = crypto.randomBytes(32).toString('hex');

        await this.codes().where('expires_at', '<', new Date()).del();
        await this.codes().insert({
            code_hash: hashToken(code),
            purpose,
            user_id: bound.userId ?? null,
            challenge: bound.challenge ?? null,
            expires_at: new Date(Date.now() + ttlMs)
        });
        return code;
    }

    async useCode(
        code: string,
        purpose: OneTimeCodePurpose
    ): Promise<OneTimeCodeRow | null> {
        const [row] = await this.codes()
            .where({ code_hash: hashToken(code), purpose })
            .del()
            .returning('*');

        return row && row.expires_at > new Date() ? row : null;
    }

    signState(payload: { challenge: string }): string {
        return jwt.sign(payload, process.env.JWT_TOKEN_SECRET as string, {
            algorithm: 'HS256',
            audience: STATE_AUDIENCE,
            expiresIn: STATE_TTL_SECONDS
        });
    }

    readState(state: string): { challenge: string } {
        return statePayload.parse(jwt.verify(
            state,
            process.env.JWT_TOKEN_SECRET as string,
            { algorithms: ['HS256'], audience: STATE_AUDIENCE }
        ));
    }

    async findOrCreateUser(profile: OAuthProfile): Promise<User> {
        const email = normalizeEmail(profile.email);

        const byProvider = await this.users()
            .where({
                provider: profile.provider,
                provider_user_id: profile.providerUserId
            })
            .first();
        if (byProvider) {
            return toUser(byProvider);
        }

        const byEmail = await this.users().where({ email }).first();
        if (!byEmail) {
            const created = await this.context.user.create({
                email,
                password: null,
                name: profile.name || email,
                role: 'user',
                provider: profile.provider,
                providerUserId: profile.providerUserId,
                avatarUrl: profile.avatarUrl ?? null,
                emailVerified: true
            });
            logger.info(
                `{auth} oauth signup provider=${profile.provider} `
                + `email=${email}`
            );
            return created;
        }

        const link = {
            provider: profile.provider,
            provider_user_id: profile.providerUserId,
            avatar_url: profile.avatarUrl ?? byEmail.avatar_url
        };
        if (byEmail.utc_email_verified_on) {
            await this.users().where({ id: byEmail.id }).update(link);
            return toUser(byEmail);
        }

        await this.users().where({ id: byEmail.id }).update({
            ...link,
            password_hash: null,
            utc_email_verified_on: new Date()
        });
        await this.context.auth.revokeSessions(byEmail.id);
        logger.warn(
            `{auth} ${profile.provider} proved ${email}: the password `
            + 'and the sessions made before that are gone'
        );
        return toUser(byEmail);
    }
}

export default OAuthModel;
