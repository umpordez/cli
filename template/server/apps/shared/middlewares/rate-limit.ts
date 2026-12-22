import type { Request, RequestHandler } from 'express';
import { rateLimit, type Options } from 'express-rate-limit';
import { TooManyRequestsError } from '#core/errors.js';

/**
 * Limits for the routes anyone can call. By IP (the default key) to
 * stop one machine, by email to stop many machines on one account.
 *
 * Counters live in this process: with more than one instance of the
 * API, each counts alone. Give `store` a shared one (Redis) then.
 * Behind nginx the IP comes from X-Forwarded-For: see TRUST_PROXY.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function limiter(
    limit: number,
    windowMs: number,
    overrides: Partial<Options> = {}
): RequestHandler {
    return rateLimit({
        limit,
        windowMs,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        // The error handler logs, translates and answers the 429.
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

// Requests without an email pass: the IP limiter and zod handle them.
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

// Only wrong passwords count, so an office behind one IP isn't locked
// out by its own successful logins.
const failuresOnly = { skipSuccessfulRequests: true };

/** 20 failures a minute per IP, 5 per email. */
export const loginLimit = [
    limiter(20, MINUTE, failuresOnly),
    emailLimiter(5, MINUTE, failuresOnly)
];

/** 10 an hour per IP, 5 per email: accounts aren't created in bulk. */
export const signupLimit = [limiter(10, HOUR), emailLimiter(5, HOUR)];

/** 5 a minute per IP, 5 an hour per email: no mail bombing an inbox. */
export const forgotPasswordLimit = [
    limiter(5, MINUTE),
    emailLimiter(5, HOUR)
];

/** 10 a minute per IP: reset tokens can't be guessed in a loop. */
export const resetPasswordLimit = limiter(10, MINUTE);

/** 60 a minute per IP: token refresh and the Apple / Google sign-in. */
export const tokenLimit = limiter(60, MINUTE);

/** 5 a minute per user. Goes after demandUser. */
export const changePasswordLimit = limiter(5, MINUTE, {
    keyGenerator: req => `user:${req.user!.id}`
});

/**
 * 60 writes a minute per IP on the public API; reads pass. A ceiling
 * against abuse: a form that sends email deserves a tighter one.
 */
export const publicWriteLimit = limiter(60, MINUTE, {
    skip: req => ['GET', 'HEAD', 'OPTIONS'].includes(req.method)
});
