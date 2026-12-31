import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { ACCESS_TOKEN_TTL_SECONDS } from '#core/models/auth.js';
//: if iap
import { isPremiumNow } from '#core/models/premium.js';
//: end
import { generateSignedUrl } from '#core/s3.js';
import type { Role } from '#shared/role.js';

const DAY = 24 * 60 * 60 * 1000;
const ACCESS_COOKIE = 'auth_token';
const REFRESH_COOKIE = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api';

function cookieOptions(path: string, maxAge: number): CookieOptions {
    const isProduction = process.env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'strict' : 'lax',
        maxAge,
        path
    };
}

interface SessionTokens {
    token: string;
    refreshToken?: string | undefined;
}

function isBrowser(req: Request): boolean {
    return typeof req.headers.origin === 'string';
}

export function answerSession(
    req: Request,
    res: Response,
    tokens: SessionTokens
): Partial<SessionTokens> {
    if (!isBrowser(req)) {
        return tokens;
    }
    res.cookie(
        ACCESS_COOKIE,
        tokens.token,
        cookieOptions('/', ACCESS_TOKEN_TTL_SECONDS * 1000)
    );
    if (tokens.refreshToken) {
        res.cookie(
            REFRESH_COOKIE,
            tokens.refreshToken,
            cookieOptions(REFRESH_COOKIE_PATH, 60 * DAY)
        );
    }
    return {};
}

export function clearSessionCookies(res: Response): void {
    res.clearCookie(ACCESS_COOKIE, { path: '/' });
    res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
}

const cookies = z.object({ [REFRESH_COOKIE]: z.string().min(10) }).partial();

export function refreshTokenOf(
    req: Request,
    fromBody?: string
): string | undefined {
    return fromBody ?? cookies.safeParse(req.cookies).data?.[REFRESH_COOKIE];
}

async function resolveAvatarUrl(
    avatarKey: string | null
): Promise<string | null> {
    if (!avatarKey) {
        return null;
    }
    return generateSignedUrl(avatarKey, 3600);
}

interface Profile {
    id: string;
    email: string;
    name: string;
    role: Role;
    avatar_key: string | null;
    //: if iap
    is_premium: boolean;
    premium_until: Date | null;
    //: end
    utc_email_verified_on: Date | null;
}

export async function userWithAvatar(user: Profile) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        email_verified: !!user.utc_email_verified_on,
        //: if iap
        is_premium: isPremiumNow(user),
        //: end
        avatar_url: await resolveAvatarUrl(user.avatar_key)
    };
}

export async function startSession(
    req: Request,
    res: Response,
    userId: string
): Promise<Partial<SessionTokens>> {
    const userAgent = req.headers['user-agent']?.slice(0, 512);
    return answerSession(req, res, {
        token: req.context.auth.generateToken(userId),
        refreshToken: await req.context.auth.issueRefreshToken(
            userId,
            userAgent
        )
    });
}

export async function answerSignIn(
    req: Request,
    res: Response,
    userId: string
): Promise<void> {
    const profile = await req.context.user.findById(userId);
    res.json({
        ok: true,
        user: await userWithAvatar(profile),
        ...await startSession(req, res, userId)
    });
}
