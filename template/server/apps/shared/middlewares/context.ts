import type { Request, Response, NextFunction } from 'express';
import Context from '#core/context.js';
import {
    matchLocale,
    type Locale
} from '#root/i18n/index.js';

export type CreateContext = (locale: Locale) => Context;

export function contextWith(createContext: CreateContext) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        req.context = createContext(matchLocale(req.acceptsLanguages()));
        next();
    };
}

export default contextWith(locale => new Context(locale));
