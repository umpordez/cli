import i18next from 'i18next';
import type { Request, Response, NextFunction } from 'express';
import {
    DEFAULT_LOCALE,
    LANGUAGES,
    LOCALES,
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

export function localePath(path: string, locale: Locale): string {
    return (localePrefix(locale) + path).replace(/(.)\/$/, '$1');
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
        href: localePath(path, l),
        active: l === current
    }));
}

function jsonLd(data: unknown): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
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
    const path = rest.replace(/[\\/]+/g, '/').replace(/(.)\/$/, '$1')
        || '/';
    const query = req.url.slice(req.path.length);

    const canonicalPath = localePath(path, locale);
    if (
        canonicalPath !== req.path
        && (req.method === 'GET' || req.method === 'HEAD')
    ) {
        res.redirect(301, canonicalPath + query);
        return;
    }
    req.url = path + query;

    const urlForLocale = (l: Locale): string =>
        siteUrl() + localePath(path, l);
    const hrefFor = (target: string): string => {
        const [page = '', hash] = target.split('#');
        return localePath(page, locale) + (hash ? `#${hash}` : '');
    };

    Object.assign(res.locals, {
        locale,
        defaultLocale: DEFAULT_LOCALE,
        t: i18next.getFixedT(locale),
        siteUrl: siteUrl(),
        urlForLocale,
        hrefFor,
        jsonLd,
        canonicalUrl: urlForLocale(locale),
        alternates: LOCALES.map(l => ({ locale: l, url: urlForLocale(l) })),
        localeOptions: localeOptions(path, locale),
        ogLocale: ogLocale(locale),
        ogLocaleAlternates: LOCALES.filter(l => l !== locale).map(ogLocale)
    });
    next();
}

export * from './locales/index.js';
