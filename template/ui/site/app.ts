import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import {
    localeMiddleware,
    preferLocale,
    localeOptions,
    localePath,
    siteUrl,
    resources,
    DEFAULT_LOCALE,
    LOCALES
} from './i18n/index.js';
import { requestLogger } from './request-logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const port = parseInt(process.env.PORT || '{{SITE_PORT}}', 10);
const isProduction = process.env.NODE_ENV === 'production';
const publicDir = path.join(__dirname, 'public');

app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const cssFile = path.join(publicDir, 'css/output.css');
const assetVersion = fs.existsSync(cssFile)
    ? Math.round(fs.statSync(cssFile).mtimeMs).toString(36)
    : '0';

app.use(requestLogger);

app.use(express.static(publicDir, {
    maxAge: isProduction ? '1d' : 0,
    redirect: false,
    setHeaders: res => {
        if (isProduction && res.req.query.v) {
            res.setHeader(
                'Cache-Control', 'public, max-age=31536000, immutable'
            );
        }
    }
}));

const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
].join('; ');

app.use((_req, res, next) => {
    res.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    next();
});

app.use(cookieParser());
app.use(localeMiddleware);

const appStoreId = /^\d+$/.test(process.env.APP_STORE_ID ?? '')
    ? process.env.APP_STORE_ID
    : '';
const playStoreId = /^[\w.]+$/.test(process.env.PLAY_STORE_ID ?? '')
    ? process.env.PLAY_STORE_ID
    : '';

app.use((_req, res, next) => {
    res.locals.baseAdminUrl = process.env.BASE_ADMIN_URL
        ?? 'http://localhost:{{ADMIN_UI_PORT}}';
    res.locals.currentYear = new Date().getFullYear();
    res.locals.assetVersion = assetVersion;
    res.locals.appStoreId = appStoreId;
    res.locals.appStoreUrl = appStoreId
        && `https://apps.apple.com/app/id${appStoreId}`;
    res.locals.playStoreUrl = playStoreId
        && `https://play.google.com/store/apps/details?id=${playStoreId}`;
    next();
});

const LEGAL_UPDATED_ON = '2026-12-22';

function legalPage(doc: 'privacy' | 'terms'): RequestHandler {
    return (_req, res) => {
        const { t, locale } = res.locals;
        res.render('pages/legal', {
            doc,
            title: `${t(`${doc}.title`)} · {{PROJECT_NAME}}`,
            description: t(`${doc}.lead`),
            updatedIso: LEGAL_UPDATED_ON,
            updatedOn: new Date(`${LEGAL_UPDATED_ON}T00:00:00Z`)
                .toLocaleDateString(locale, {
                    dateStyle: 'long',
                    timeZone: 'UTC'
                })
        });
    };
}

const PUBLIC_PATHS = ['/', '/privacy', '/terms'];

app.get(PUBLIC_PATHS, preferLocale);

app.get('/', (_req, res) => {
    res.render('pages/home');
});
app.get('/privacy', legalPage('privacy'));
app.get('/terms', legalPage('terms'));

const MOVED: Record<string, string> = {
    '/privacidade': '/privacy',
    '/termos': '/terms'
};

for (const [from, to] of Object.entries(MOVED)) {
    app.get(from, (_req, res) => {
        res.redirect(301, res.locals.hrefFor(to));
    });
}

app.get('/sitemap.xml', (_req, res) => {
    const baseUrl = siteUrl();

    const urls = PUBLIC_PATHS.flatMap(page => {
        const alternates = LOCALES.map(l =>
            `<xhtml:link rel="alternate" hreflang="${l}" `
            + `href="${baseUrl}${localePath(page, l)}" />`
        ).join('');
        return LOCALES.map(l =>
            `<url><loc>${baseUrl}${localePath(page, l)}</loc>`
            + `${alternates}</url>`
        );
    });

    res.set('Content-Type', 'application/xml');
    res.send(
        '<?xml version="1.0" encoding="UTF-8"?>'
        + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        + 'xmlns:xhtml="http://www.w3.org/1999/xhtml">'
        + urls.join('')
        + '</urlset>'
    );
});

app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
        `User-agent: *\nAllow: /\nSitemap: ${siteUrl()}/sitemap.xml\n`
    );
});

app.use((_req, res) => {
    res.status(404).render('pages/not-found', {
        title: `${res.locals.t('notFound.title')} · {{PROJECT_NAME}}`,
        noindex: true,
        localeOptions: localeOptions('/', res.locals.locale)
    });
});

const onError: ErrorRequestHandler = (err, req, res, _next) => {
    console.error(`[site] ${req.method} ${req.path} failed`, err);
    res.status(500).type('text/plain').send('Internal Server Error');
};

app.use(onError);

function starterTexts(value: unknown, key = ''): string[] {
    if (typeof value === 'string') {
        return value.includes('TODO') ? [key] : [];
    }
    if (typeof value !== 'object' || value === null) {
        return [];
    }
    return Object.entries(value).flatMap(([name, inner]) =>
        starterTexts(inner, key ? `${key}.${name}` : name)
    );
}

app.listen(port, () => {
    console.log(`Site running on http://localhost:${port}`);
    const starter = starterTexts(resources[DEFAULT_LOCALE].translation);
    if (starter.length) {
        console.warn(
            `[site] ${starter.length} texts of i18n/locales/ still say `
            + `TODO: ${starter.join(', ')}`
        );
    }
});
