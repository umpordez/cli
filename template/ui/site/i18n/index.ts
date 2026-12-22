/**
 * i18n for the public site. The language lives in the URL (best for
 * SEO): the default one has no prefix, the others do (`/en/...`).
 * Which languages exist: ./locales/index.ts.
 *
 * Every page gets <html lang>, a canonical URL, hreflang alternates
 * (x-default → default language) and og:locale from the locals set
 * here; the head partial prints them.
 */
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
    // A project with no description shows nothing, not the key.
    returnEmptyString: true,
    interpolation: { escapeValue: false }
});

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        resources: { translation: Messages };
    }
}

/**
 * Where the site is published, with no slash at the end. Absolute
 * URLs (canonical, hreflang, og:image, sitemap) start with it. A
 * function because .env is loaded after this module.
 */
export function siteUrl(): string {
    return (process.env.SITE_URL ?? 'https://{{DOMAIN}}')
        .replace(/\/+$/, '');
}

// The default language has no prefix.
function localePrefix(locale: string): string {
    return locale === DEFAULT_LOCALE ? '' : `/${locale.toLowerCase()}`;
}

/** Path of a page in a language: ('/about', 'en') → '/en/about'. */
export function localePath(path: string, locale: Locale): string {
    // The home page of a language is '/en', not '/en/'.
    return (localePrefix(locale) + path).replace(/(.)\/$/, '$1');
}

// 'en' → 'en_US', 'pt-BR' → 'pt_BR'
function ogLocale(locale: Locale): string {
    const { language, region } = new Intl.Locale(locale).maximize();
    return `${language}_${region}`;
}

/** The language menu: `path` in every language. */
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

/**
 * Structured data goes raw inside a <script>: a '<' in a text (a
 * '</script>') must not end the tag early.
 */
function jsonLd(data: unknown): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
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
    const segment = req.path.split('/')[1];
    const prefixed = LOCALES
        .find(l => l.toLowerCase() === segment.toLowerCase());
    const locale = prefixed ?? DEFAULT_LOCALE;
    const rest = prefixed ? req.path.slice(segment.length + 1) : req.path;
    // Slashes are collapsed so '//other.site' can never be where a
    // redirect points.
    const path = rest.replace(/[\\/]+/g, '/').replace(/(.)\/$/, '$1')
        || '/';
    const query = req.url.slice(req.path.length);

    // One URL per page: '/about/', '/EN/about' and the default
    // language with its prefix all move to the canonical one.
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
        const [page, hash] = target.split('#');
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
