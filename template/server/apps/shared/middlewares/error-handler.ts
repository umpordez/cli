import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError } from '#core/errors.js';
import logger from '#core/logger.js';
import { redactUrl } from '#core/redact.js';
import type { ErrorKey } from '#root/i18n/index.js';

// body-parser and multer throw their own errors for what is the
// client's fault. Without this they would all answer 500.
function clientError(err: Error): AppError | null {
    const { type, code } = err as { type?: string; code?: string };
    if (type === 'entity.too.large') {
        return new AppError('payloadTooLarge', 413);
    }
    if (type === 'entity.parse.failed') {
        return new ValidationError('bodyInvalid');
    }
    if (code === 'LIMIT_FILE_SIZE') {
        return new AppError('fileTooLarge', 413);
    }
    return null;
}

/** The one place where errors are logged, translated and answered. */
export default function errorHandler(
    thrown: Error,
    req: Request,
    res: Response,
    _next: NextFunction
): void {
    const err = clientError(thrown) ?? thrown;
    const { t } = req.context;
    const translate = (key: string, fallback = key) =>
        t(`errors.${key as ErrorKey}`, fallback);

    const isZod = err instanceof ZodError;
    const status = isZod
        ? 400
        : err instanceof AppError ? err.statusCode : 500;
    const details = {
        status: String(status),
        path: redactUrl(req.originalUrl),
        method: req.method,
        userId: req.user?.id,
        ip: req.ip
    };

    if (status >= 500) {
        logger.error(err.message, { ...details, stack: err.stack });
    } else {
        const reason = isZod
            ? err.issues.map(i => `${i.path.join('.')}=${i.message}`)
                .join(', ')
            : err.message;
        logger.warn(`{route} ${err.name}: ${reason}`, details);
    }

    if (isZod) {
        const errors = err.issues.map(issue => {
            const field = issue.path.join('.');
            return {
                field,
                // zod's built-in messages are English only: a schema
                // without an ErrorKey gets a generic, translated one.
                message: translate(
                    issue.message, t('errors.fieldInvalid', { field })
                )
            };
        });
        res.status(status).json({
            ok: false,
            code: 'fieldInvalid',
            message: errors.map(e => e.message).join(', '),
            errors
        });
        return;
    }

    // `code` is language-independent, for clients that need to branch.
    const code = err instanceof AppError ? err.message : 'internal';
    res.status(status).json({ ok: false, code, message: translate(code) });
}
