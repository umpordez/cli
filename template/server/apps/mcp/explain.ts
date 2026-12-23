import { ZodError } from 'zod';
import { AppError } from '#core/errors.js';
import logger, { type Logger } from '#core/logger.js';
import {
    DEFAULT_LOCALE,
    translator,
    type ErrorKey
} from '#root/i18n/index.js';
import { INTERNAL } from './runtime/errors.js';

const isRefusal = (err: unknown): err is AppError =>
    err instanceof AppError && err.statusCode < 500;

const t = translator(DEFAULT_LOCALE);

export function explain(err: unknown): string {
    if (isRefusal(err)) {
        return `${err.message}: ${t(`errors.${err.message as ErrorKey}`)}`;
    }
    if (err instanceof ZodError) {
        const fields = err.issues.map(({ path }) => path.join('.'));
        return `fieldInvalid: ${fields.join(', ')}`;
    }
    return INTERNAL;
}

export const toolLog: Logger = {
    ...logger,
    error: (message, err) => {
        if (isRefusal(err)) {
            logger.warn(`${message}: ${err.message}`);
            return;
        }
        logger.error(message, err);
    }
};
