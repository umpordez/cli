import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError } from '#core/errors.js';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import type { ErrorKey } from '#i18n/index.js';

const UNREADABLE_BODY_TYPES = [
    'charset.unsupported', 'encoding.unsupported',
    'request.aborted', 'request.size.invalid'
];

function clientError(err: Error): AppError | null {
    const { type, code } = err as { type?: string; code?: string };
    if (type === 'entity.too.large') {
        return new AppError('payloadTooLarge', 413);
    }
    if (type === 'entity.parse.failed'
        || UNREADABLE_BODY_TYPES.includes(type ?? '')
        || code?.startsWith('Z_')) {
        return new ValidationError('bodyInvalid');
    }
    if (code === 'LIMIT_FILE_SIZE') {
        return new AppError('fileTooLarge', 413);
    }
    return null;
}

function statusOf(err: Error): number {
    if (err instanceof ZodError) {
        return 400;
    }
    return err instanceof AppError ? err.statusCode : 500;
}

function reasonOf(err: Error): string {
    return err instanceof ZodError
        ? err.issues.map(i => `${i.path.join('.')}=${i.message}`).join(', ')
        : err.message;
}

function logFailure(err: Error, status: number, req: Request): void {
    const details = {
        status: String(status),
        path: redactUrl(req.originalUrl),
        method: req.method,
        userId: req.user?.id,
        ip: req.ip
    };
    if (status >= 500) {
        logger.error(err.message, { ...details, stack: err.stack });
        return;
    }
    logger.warn(`{route} ${err.name}: ${reasonOf(err)}`, details);
}

function translate(req: Request, key: string, fallback = key): string {
    return req.context.t(`errors.${key as ErrorKey}`, fallback);
}

function fieldErrors(
    err: ZodError, req: Request
): { field: string; message: string }[] {
    return err.issues.map(({ path, message }) => {
        const field = path.join('.');
        return {
            field,
            message: translate(
                req, message, req.context.t('errors.fieldInvalid', { field })
            )
        };
    });
}

export default function errorHandler(
    thrown: Error,
    req: Request,
    res: Response,
    _next: NextFunction
): void {
    const err = clientError(thrown) ?? thrown;
    const status = statusOf(err);
    logFailure(err, status, req);

    if (err instanceof ZodError) {
        const errors = fieldErrors(err, req);
        res.status(status).json({
            ok: false,
            code: 'fieldInvalid',
            message: errors.map(e => e.message).join(', '),
            errors
        });
        return;
    }

    const code = err instanceof AppError ? err.message : 'internal';
    res.status(status).json({
        ok: false, code, message: translate(req, code)
    });
}
