import type { Request, RequestHandler } from 'express';
import { rateLimit, type Options } from 'express-rate-limit';
import { TooManyRequestsError } from '#core/errors.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export function limiter(
    limit: number,
    windowMs: number,
    overrides: Partial<Options> = {}
): RequestHandler {
    return rateLimit({
        limit,
        windowMs,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, _res, next) => next(new TooManyRequestsError()),
        ...overrides
    });
}

function emailOf(req: Request): string | null {
    const email: unknown = req.body?.email;
    return typeof email === 'string' && email.trim()
        ? email.trim().toLowerCase()
        : null;
}

function emailLimiter(
    limit: number,
    windowMs: number,
    overrides: Partial<Options> = {}
): RequestHandler {
    return limiter(limit, windowMs, {
        keyGenerator: req => `email:${emailOf(req)}`,
        skip: req => emailOf(req) === null,
        ...overrides
    });
}

export const failuresOnly = { skipSuccessfulRequests: true };

export const loginLimit = [
    limiter(20, MINUTE, failuresOnly),
    emailLimiter(5, MINUTE, failuresOnly)
];

export const signupLimit = [limiter(10, HOUR), emailLimiter(5, HOUR)];

export const forgotPasswordLimit = [
    limiter(5, MINUTE),
    emailLimiter(5, HOUR)
];

export const resetPasswordLimit = limiter(10, MINUTE);

export const tokenLimit = limiter(60, MINUTE);

export function userLimiter(limit: number, windowMs: number): RequestHandler {
    return limiter(limit, windowMs, {
        keyGenerator: req => `user:${req.user?.id ?? 'nobody'}`
    });
}

export const changePasswordLimit = userLimiter(5, MINUTE);

export const backupLimit = userLimiter(20, HOUR);

export const publicWriteLimit = limiter(60, MINUTE, {
    skip: req => ['GET', 'HEAD', 'OPTIONS'].includes(req.method)
});
