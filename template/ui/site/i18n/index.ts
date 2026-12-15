/**
 * i18n for the public site. The language lives in the URL (best for
 * SEO): the default one has no prefix, the others do (`/en/...`).
 * Which languages exist: ./locales/index.ts.
 *
 * Every page gets <html lang>, a canonical URL, hreflang alternates
 * (x-default → default language) and og:locale from the locals set
 * here; the header partial prints them.
 */
import i18next from 'i18next';
import type { Request, Response, NextFunction } from 'express';
import {
    DEFAULT_LOCALE,
    LOCALES,
    resources,
    type Locale,
    type Messages
} from './locales/index.js';

void i18next.init({
    resources,
    lng: DEFAULT_LOCALE,
    fallbackLng: DEFAULT_LOCALE,
    interpolation: { escapeValue: false }
});

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        resources: { translation: Messages };
    }
}

// The default language has no prefix.
function localePrefix(locale: string): string {
    return locale === DEFAULT_LOCALE ? '' : `/${locale.toLowerCase()}`;
}

/** Path of a page in a language: ('/about', 'en') → '/en/about'. */
export function localePath(path: string, locale: Locale): string {
    return localePrefix(locale) + path;
}

// 'en' → 'en_US', 'pt-BR' → 'pt_BR'
function ogLocale(locale: Locale): string {
    const { language, region } = new Intl.Locale(locale).maximize();
    return `${language}_${region}`;
}

/**
 * Strips the language prefix from the URL — routes only ever see
 * `/about` — and sets what the views need. Mounted before any route.
 */
export function localeMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const first = `/${req.path.split('/')[1].toLowerCase()}`;
    const locale = LOCALES.find(l => localePrefix(l) === first)
        ?? DEFAULT_LOCALE;

    req.url = req.url.slice(localePrefix(locale).length);
    if (!req.url.startsWith('/')) {
        req.url = `/${req.url}`;
    }

    const path = req.path;
    const urlForLocale = (l: Locale) =>
        (process.env.SITE_URL ?? '') + localePath(path, l);

    Object.assign(res.locals, {
        locale,
        defaultLocale: DEFAULT_LOCALE,
        t: i18next.getFixedT(locale),
        urlForLocale,
        canonicalUrl: urlForLocale(locale),
        alternates: LOCALES.map(l => ({ locale: l, url: urlForLocale(l) })),
        ogLocale: ogLocale(locale),
        ogLocaleAlternates: LOCALES.filter(l => l !== locale).map(ogLocale)
    });
    next();
}

export * from './locales/index.js';
