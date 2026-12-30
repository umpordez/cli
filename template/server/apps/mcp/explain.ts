import { AppError } from '#core/errors.js';
import logger, { type Logger } from '#core/logger.js';
import { matchLocale, translator, type ErrorKey } from '#root/i18n/index.js';
import { explain as explainTool } from './runtime/errors.js';

const isRefusal = (err: unknown): err is AppError =>
    err instanceof AppError && err.statusCode < 500;

const t = translator(matchLocale(['en']));

export function explain(err: unknown): string {
    return isRefusal(err)
        ? `${err.message}: ${t(`errors.${err.message as ErrorKey}`)}`
        : explainTool(err);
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
