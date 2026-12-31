import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import BaseModel from './base-model.js';
import type {
    EmailTokenPurpose,
    EmailTokenRow,
    OneTimeCodePurpose,
    OneTimeCodeRow,
    RefreshTokenRow,
    UserRow
} from './rows.js';
import {
    sendEmail,
    isEmailConfigured,
    type EmailTemplate
} from '#core/email.js';
import logger from '#core/logger.js';
import {
    hashPassword,
    passwordMatches,
    PASSWORD_MIN
} from '#core/passwords.js';
import { redactUrl } from '#core/redact.js';
import {
    ValidationError,
    UnauthorizedError,
    NotFoundError
} from '#core/errors.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const REFRESH_TOKEN_TTL_MS = 60 * DAY;
export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;

const EMAIL_TOKENS: Record<EmailTokenPurpose, {
    ttlMs: number;
    page: 'recover' | 'verify';
    template: EmailTemplate;
}> = {
    reset: { ttlMs: 60 * MINUTE, page: 'recover', template: 'forgetPassword' },
    invite: { ttlMs: 7 * DAY, page: 'recover', template: 'memberInvite' },
    verify: { ttlMs: 2 * DAY, page: 'verify', template: 'verifyEmail' }
};

const SETS_A_PASSWORD: EmailTokenPurpose[] = ['reset', 'invite'];

const tokenPayload = z.object({
    user_id: z.uuid(),
    iat: z.number()
});

type TokenPayload = z.infer<typeof tokenPayload>;

const STATE_AUDIENCE = 'oauth-state';
const STATE_TTL_SECONDS = 10 * 60;

export const challengeField = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const statePayload = z.object({ challenge: challengeField });

function hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function normalize(email: string): string {
    return email.toLowerCase().trim();
}

interface OAuthProfile {
    provider: 'google' | 'apple';
    providerUserId: string;
    email: string;
    name?: string | null;
    avatarUrl?: string | null;
}

export interface User {
    id: string;
    email: string;
    name: string;
    role: string;
    utc_created_on: string;
}

export interface LoginResult {
    user: User;
    token: string;
}

export interface SignupResult {
    user: User;
    account: { id: string; name: string; status: string };
    token: string;
}

interface Session {
    user: User;
    token: string;
    refreshToken: string;
}

function toUser(row: User): User {
    return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        utc_created_on: row.utc_created_on
    };
}

class AuthModel extends BaseModel {
    private users() {
        return this.knex<UserRow>('users');
    }

    private codes() {
        return this.knex<OneTimeCodeRow>('one_time_codes');
    }

    private emailTokens() {
        return this.knex<EmailTokenRow>('password_reset_tokens');
    }

    generateToken(userId: string): string {
        return jwt.sign(
            { user_id: userId },
            process.env.JWT_TOKEN_SECRET as string,
            { algorithm: 'HS256', expiresIn: ACCESS_TOKEN_TTL_SECONDS }
        );
    }

    async issueRefreshToken(
        userId: string,
        userAgent?: string | null
    ): Promise<string> {
        const token = crypto.randomBytes(48).toString('hex');
        await this.knex<RefreshTokenRow>('refresh_tokens').insert({
            user_id: userId,
            token_hash: hashToken(token),
            expires_at: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
            user_agent: userAgent ?? null
        });
        return token;
    }

    async rotateRefreshToken(refreshToken: string): Promise<Session> {
        const [row] = await this.knex<RefreshTokenRow>('refresh_tokens')
            .where({ token_hash: hashToken(refreshToken) })
            .del()
            .returning('*');

        if (!row) {
            throw new UnauthorizedError('refreshTokenInvalid');
        }
        if (row.expires_at < new Date()) {
            throw new UnauthorizedError('refreshTokenExpired');
        }

        const user = await this.knex<UserRow>('users')
            .select('id', 'email', 'name', 'role', 'utc_created_on')
            .where({ id: row.user_id })
            .first();
        if (!user) {
            throw new UnauthorizedError('userNotFound');
        }

        return {
            user,
            token: this.generateToken(user.id),
            refreshToken: await this.issueRefreshToken(
                user.id,
                row.user_agent
            )
        };
    }

    async revokeRefreshToken(refreshToken: string): Promise<void> {
        await this.knex<RefreshTokenRow>('refresh_tokens')
            .where({ token_hash: hashToken(refreshToken) })
            .del();
    }

    async revokeSessions(
        userId: string,
        keepRefreshToken?: string
    ): Promise<void> {
        await this.knex<RefreshTokenRow>('refresh_tokens')
            .where({ user_id: userId })
            .whereNot({
                token_hash: keepRefreshToken ? hashToken(keepRefreshToken) : ''
            })
            .del();

        const revokedOn = new Date(Math.floor(Date.now() / 1000) * 1000);
        await this.knex<UserRow>('users')
            .where({ id: userId })
            .update({ utc_sessions_revoked_on: revokedOn });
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
        const [row] = await this.knex<OneTimeCodeRow>('one_time_codes')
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

    async findOrCreateOAuthUser(profile: OAuthProfile): Promise<User> {
        const email = normalize(profile.email);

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
        await this.revokeSessions(byEmail.id);
        logger.warn(
            `{auth} ${profile.provider} proved ${email}: the password `
            + 'and the sessions made before that are gone'
        );
        return toUser(byEmail);
    }

    verifyToken(token: string): TokenPayload {
        return tokenPayload.parse(jwt.verify(
            token,
            process.env.JWT_TOKEN_SECRET as string,
            { algorithms: ['HS256'] }
        ));
    }

    async hasPassword(email: string, password: string): Promise<boolean> {
        const user = await this.knex<UserRow>('users')
            .select('password_hash')
            .where({ email: normalize(email) })
            .first();

        return passwordMatches(password, user?.password_hash);
    }

    async login(email: string, password: string): Promise<LoginResult> {
        if (!email || !password) {
            throw new ValidationError('credentialsRequired');
        }

        const user = await this.knex<UserRow>('users')
            .where({ email: normalize(email) })
            .first();

        const isValid = await passwordMatches(password, user?.password_hash);
        if (!user || !isValid) {
            throw new UnauthorizedError('credentialsInvalid');
        }

        logger.info(`{auth} login for ${user.email}`);

        return { user: toUser(user), token: this.generateToken(user.id) };
    }

    async signup(data: {
        email: string;
        password: string;
        name: string;
        accountName?: string | undefined;
    }): Promise<SignupResult> {
        if (!data.email || !data.password) {
            throw new ValidationError('credentialsRequired');
        }
        if (!data.name) {
            throw new ValidationError('nameRequired');
        }
        if (data.password.length < PASSWORD_MIN) {
            throw new ValidationError('passwordTooShort');
        }

        const user = await this.context.user.create({
            email: data.email,
            password: data.password,
            name: data.name,
            role: 'user',
            accountName: data.accountName
        });

        const account = await this.knex('user_in_accounts as ua')
            .join('accounts as a', 'a.id', 'ua.account_id')
            .where('ua.user_id', user.id)
            .first<SignupResult['account']>('a.id', 'a.name', 'a.status');
        if (!account) {
            throw new Error(`signup left ${user.email} without an account`);
        }

        logger.info(`{auth} signup for ${user.email}, account=${account.name}`);

        await this.sendEmailLink(user, 'verify');

        return { user, account, token: this.generateToken(user.id) };
    }

    async sendEmailLink(
        user: Pick<User, 'id' | 'email' | 'name'>,
        purpose: EmailTokenPurpose,
        variables: Record<string, unknown> = {}
    ): Promise<void> {
        const { ttlMs, page, template } = EMAIL_TOKENS[purpose];
        const token = crypto.randomBytes(32).toString('hex');

        await this.emailTokens()
            .where({ user_id: user.id, used: false })
            .whereIn(
                'purpose',
                purpose === 'verify' ? ['verify'] : SETS_A_PASSWORD
            )
            .update({ used: true });
        await this.emailTokens().insert({
            user_id: user.id,
            token_hash: hashToken(token),
            purpose,
            expires_at: new Date(Date.now() + ttlMs)
        });

        const baseUiUrl = process.env.BASE_UI_URL
            || 'http://localhost:{{ADMIN_UI_PORT}}';
        const linkUrl = `${baseUiUrl}/${page}/${token}`;

        if (!isEmailConfigured()) {
            const link = process.env.NODE_ENV === 'production'
                ? redactUrl(linkUrl)
                : linkUrl;
            logger.warn(
                `{auth} email not configured, ${purpose} link not sent: `
                + link
            );
            return;
        }

        const { locale } = this.context;
        sendEmail(user.email, template, {
            ...variables,
            user: { name: user.name || user.email },
            linkUrl
        }, locale).catch((err: unknown) => {
            logger.error(`{auth} ${purpose} email not sent`, err);
        });
    }

    async forgotPassword(email: string): Promise<void> {
        if (!email) {
            throw new ValidationError('emailRequired');
        }

        const user = await this.knex<UserRow>('users')
            .select('id', 'email', 'name')
            .where({ email: normalize(email) })
            .first();

        if (!user) {
            logger.info('{auth} forgot-password for an unknown email');
            return;
        }

        await this.sendEmailLink(user, 'reset');
    }

    private async useEmailToken(
        token: string,
        purposes: EmailTokenPurpose[]
    ): Promise<string | null> {
        const [used] = await this.knex<EmailTokenRow>('password_reset_tokens')
            .where({ token_hash: hashToken(token), used: false })
            .whereIn('purpose', purposes)
            .where('expires_at', '>', new Date())
            .update({ used: true })
            .returning('user_id');

        return used?.user_id ?? null;
    }

    async validateResetToken(token: string): Promise<boolean> {
        const resetToken = await this
            .knex<EmailTokenRow>('password_reset_tokens')
            .where({ token_hash: hashToken(token), used: false })
            .whereIn('purpose', SETS_A_PASSWORD)
            .where('expires_at', '>', new Date())
            .first();

        return !!resetToken;
    }

    async resetPassword(token: string, password: string): Promise<void> {
        if (!token || !password || password.length < PASSWORD_MIN) {
            throw new ValidationError('passwordTooShort');
        }

        const userId = await this.useEmailToken(token, SETS_A_PASSWORD);
        if (!userId) {
            throw new NotFoundError('resetTokenInvalid');
        }

        await this.knex<UserRow>('users')
            .where({ id: userId })
            .update({
                password_hash: await hashPassword(password),
                utc_email_verified_on: this.knex.raw(
                    'COALESCE(utc_email_verified_on, NOW())'
                )
            });

        await this.revokeSessions(userId);

        logger.info(`{auth} password reset for user_id=${userId}`);
    }

    async verifyEmail(token: string): Promise<void> {
        const userId = await this.useEmailToken(token, ['verify']);
        if (!userId) {
            throw new NotFoundError('resetTokenInvalid');
        }

        await this.knex<UserRow>('users')
            .where({ id: userId })
            .update({ utc_email_verified_on: new Date() });

        logger.info(`{auth} email verified for user_id=${userId}`);
    }

    async demandPassword(userId: string, password: string): Promise<void> {
        const user = await this.knex<UserRow>('users')
            .select('password_hash')
            .where({ id: userId })
            .first();

        if (!await passwordMatches(password, user?.password_hash)) {
            throw new ValidationError('passwordIncorrect');
        }
    }

    async changePassword(
        userId: string,
        currentPassword: string,
        newPassword: string,
        keepRefreshToken?: string
    ): Promise<void> {
        if (!currentPassword || !newPassword) {
            throw new ValidationError('passwordsRequired');
        }
        if (newPassword.length < PASSWORD_MIN) {
            throw new ValidationError('passwordTooShort');
        }

        await this.demandPassword(userId, currentPassword);

        await this.knex<UserRow>('users')
            .where({ id: userId })
            .update({ password_hash: await hashPassword(newPassword) });

        await this.revokeSessions(userId, keepRefreshToken);

        logger.info(`{auth} password changed for user_id=${userId}`);
    }

    async getUserByToken(token: string): Promise<User | null> {
        let decoded: TokenPayload;
        try {
            decoded = this.verifyToken(token);
        } catch (err) {
            if (
                !(err instanceof jwt.JsonWebTokenError)
                && !(err instanceof z.ZodError)
            ) {
                logger.error('{auth} could not read the token', err);
            }
            return null;
        }

        const row = await this.knex<UserRow>('users')
            .select(
                'id', 'email', 'name', 'role', 'utc_created_on',
                'utc_sessions_revoked_on'
            )
            .where({ id: decoded.user_id })
            .first();
        if (!row) {
            return null;
        }

        const revokedOn = row.utc_sessions_revoked_on;
        if (revokedOn && decoded.iat * 1000 < revokedOn.getTime()) {
            return null;
        }
        return toUser(row);
    }
}

export default AuthModel;
