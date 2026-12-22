import type { ErrorKey } from '#root/i18n/index.js';

/**
 * Errors the client gets to see. `message` is a key of `errors` in
 * i18n/locales: the error handler translates it to the language of the
 * request, and logs keep the stable key.
 */
export class AppError extends Error {
    statusCode: number;

    constructor(key: ErrorKey, statusCode: number = 500) {
        super(key);
        this.name = new.target.name;
        this.statusCode = statusCode;
    }
}

export class ValidationError extends AppError {
    constructor(key: ErrorKey) {
        super(key, 400);
    }
}

export class UnauthorizedError extends AppError {
    constructor(key: ErrorKey = 'unauthorized') {
        super(key, 401);
    }
}

export class ForbiddenError extends AppError {
    constructor(key: ErrorKey = 'forbidden') {
        super(key, 403);
    }
}

export class NotFoundError extends AppError {
    constructor(key: ErrorKey = 'notFound') {
        super(key, 404);
    }
}

export class ConflictError extends AppError {
    constructor(key: ErrorKey) {
        super(key, 409);
    }
}

export class TooManyRequestsError extends AppError {
    constructor(key: ErrorKey = 'tooManyRequests') {
        super(key, 429);
    }
}
