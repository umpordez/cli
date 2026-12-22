import type { Request, Response, NextFunction } from 'express';
import Context from '#core/context.js';
import {
    DEFAULT_LOCALE,
    LOCALES,
    type Locale
} from '#root/i18n/index.js';

export type CreateContext = (locale: Locale) => Context;

export function contextWith(createContext: CreateContext) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const locale = req.acceptsLanguages(LOCALES) || DEFAULT_LOCALE;
        req.context = createContext(locale as Locale);
        next();
    };
}

export default contextWith(locale => new Context(locale));
