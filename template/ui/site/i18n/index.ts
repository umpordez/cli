import i18next from 'i18next';
import type { Request, Response, NextFunction } from 'express';
import {
    DEFAULT_LOCALE,
    LANGUAGES,
    LOCALES,
    matchLocale,
    resources,
    type Locale,
    type Messages
} from './locales/index.js';

void i18next.init({
    resources,
    lng: DEFAULT_LOCALE,
    fallbackLng: DEFAULT_LOCALE,
    returnEmptyString: true,
    interpolation: { escapeValue: false }
});

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        resources: { translation: Messages };
    }
}

export function siteUrl(): string {
    return (process.env.SITE_URL ?? 'https://{{DOMAIN}}')
        .replace(/\/+$/, '');
}

function localePrefix(locale: string): string {
    return locale === DEFAULT_LOCALE ? '' : `/${locale.toLowerCase()}`;
}

function withoutLastSlash(path: string): string {
    return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

export function localePath(path: string, locale: Locale): string {
    return withoutLastSlash(localePrefix(locale) + path);
}

const urlFor = (path: string, locale: Locale): string =>
    siteUrl() + localePath(path, locale);

function hrefFor(target: string, locale: Locale): string {
    const [page = '', hash] = target.split('#');
    return localePath(page, locale) + (hash ? `#${hash}` : '');
}

function ogLocale(locale: Locale): string {
    const { language, region } = new Intl.Locale(locale).maximize();
    return `${language}_${region}`;
}

export function localeOptions(path: string, current: Locale): {
    locale: Locale;
    name: string;
    href: string;
    active: boolean;
}[] {
    return LOCALES.map(l => ({
        locale: l,
        name: LANGUAGES[l].name,
        href: `${localePath(path, l)}?lang=${l}`,
        active: l === current
    }));
}

function jsonLd(data: unknown): string {
    return JSON.stringify(data).replaceAll('<', '\\u003c');
}

const LOCALE_COOKIE = 'locale';
const YEAR = 365 * 24 * 60 * 60 * 1000;

export function preferLocale(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    if (res.locals.locale !== DEFAULT_LOCALE) {
        next();
        return;
    }
    res.vary('Accept-Language, Cookie');
    const wanted = matchLocale(
        req.cookies[LOCALE_COOKIE] ?? req.acceptsLanguages()
    );
    if (wanted === DEFAULT_LOCALE) {
        next();
        return;
    }
    const query = req.url.slice(req.path.length);
    res.redirect(302, localePath(req.path, wanted) + query);
}

export function localeMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const segment = req.path.split('/')[1] ?? '';
    const prefixed = LOCALES
        .find(l => l.toLowerCase() === segment.toLowerCase());
    const locale = prefixed ?? DEFAULT_LOCALE;
    const rest = prefixed ? req.path.slice(segment.length + 1) : req.path;
    const path = withoutLastSlash(rest.replace(/[\\/]+/g, '/')) || '/';
    const query = req.url.slice(req.path.length);

    const picked = LOCALES.find(l => l === req.query.lang);
    if (picked) {
        res.cookie(LOCALE_COOKIE, picked, {
            maxAge: YEAR, httpOnly: true, sameSite: 'lax'
        });
        res.redirect(302, localePath(path, picked));
        return;
    }

    const canonicalPath = localePath(path, locale);
    if (
        canonicalPath !== req.path
        && (req.method === 'GET' || req.method === 'HEAD')
    ) {
        res.redirect(301, canonicalPath + query);
        return;
    }
    req.url = path + query;

    Object.assign(res.locals, {
        locale,
        defaultLocale: DEFAULT_LOCALE,
        t: i18next.getFixedT(locale),
        siteUrl: siteUrl(),
        urlForLocale: (l: Locale) => urlFor(path, l),
        hrefFor: (target: string) => hrefFor(target, locale),
        jsonLd,
        canonicalUrl: urlFor(path, locale),
        alternates: LOCALES.map(l => ({ locale: l, url: urlFor(path, l) })),
        localeOptions: localeOptions(path, locale),
        ogLocale: ogLocale(locale),
        ogLocaleAlternates: LOCALES.filter(l => l !== locale).map(ogLocale)
    });
    next();
}

export * from './locales/index.js';
