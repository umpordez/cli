import type { Request, Response, NextFunction } from 'express';
import Context from '#core/context.js';
import {
    DEFAULT_LOCALE,
    LOCALES,
    type Locale
} from '#root/i18n/index.js';

export type CreateContext = (locale: Locale) => Context;

/** The context middleware over another Context: tests swap a model. */
export function contextWith(createContext: CreateContext) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const locale = req.acceptsLanguages(LOCALES) || DEFAULT_LOCALE;
        req.context = createContext(locale as Locale);
        next();
    };
}

/**
 * Fresh Context per request, in the language the client asked for.
 * Models reach across other models via `req.context.<other>` rather
 * than singletons. Mounted first: the error handler needs it.
 */
export default contextWith(locale => new Context(locale));
