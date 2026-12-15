import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '#core/errors.js';
import logger from '#core/logger.js';
import type { ErrorKey } from '#root/i18n/index.js';

/** The one place where errors are logged, translated and answered. */
export default function errorHandler(
    err: Error,
    req: Request,
    res: Response,
    _next: NextFunction
): void {
    const { t } = req.context;
    const translate = (key: string, fallback = key) =>
        t(`errors.${key as ErrorKey}`, fallback);

    const isZod = err instanceof ZodError;
    const status = isZod
        ? 400
        : err instanceof AppError ? err.statusCode : 500;
    const details = {
        status: String(status),
        path: req.originalUrl,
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
