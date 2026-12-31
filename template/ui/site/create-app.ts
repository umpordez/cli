import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type {
    Express, NextFunction, Request, RequestHandler, Response
} from 'express';
import {
    localeMiddleware,
    preferLocale,
    localeOptions,
    localePath,
    siteUrl,
    LOCALES
} from './i18n/index.js';
import { requestLogger } from './request-logger.js';

const PUBLIC_DIR = path.join(import.meta.dirname, 'public');

function assetVersion(): string {
    const cssFile = path.join(PUBLIC_DIR, 'css/output.css');
    return fs.existsSync(cssFile)
        ? Math.round(fs.statSync(cssFile).mtimeMs).toString(36)
        : '0';
}

function publicFiles(): RequestHandler {
    const isProduction = process.env.NODE_ENV === 'production';
    return express.static(PUBLIC_DIR, {
        maxAge: isProduction ? '1d' : 0,
        redirect: false,
        setHeaders: res => {
            if (isProduction && res.req.query.v) {
                res.setHeader(
                    'Cache-Control', 'public, max-age=31536000, immutable'
                );
            }
        }
    });
}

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

function setSecurityPolicy(
    _req: Request, res: Response, next: NextFunction
): void {
    res.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    next();
}

function envMatching(name: string, format: RegExp): string {
    const value = process.env[name] ?? '';
    return format.test(value) ? value : '';
}

function setPageData(): RequestHandler {
    const appStoreId = envMatching('APP_STORE_ID', /^\d+$/);
    const playStoreId = envMatching('PLAY_STORE_ID', /^[\w.]+$/);
    const data = {
        baseAdminUrl: process.env.BASE_ADMIN_URL
            ?? 'http://localhost:{{ADMIN_UI_PORT}}',
        assetVersion: assetVersion(),
        appStoreId,
        appStoreUrl: appStoreId
            && `https://apps.apple.com/app/id${appStoreId}`,
        playStoreUrl: playStoreId
            && `https://play.google.com/store/apps/details?id=${playStoreId}`
    };
    return (_req, res, next) => {
        Object.assign(res.locals, data, {
            currentYear: new Date().getFullYear()
        });
        next();
    };
}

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

const MOVED: Record<string, string> = {
    '/privacidade': '/privacy',
    '/termos': '/terms'
};

function sendSitemap(_req: Request, res: Response): void {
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
}

function sendRobots(_req: Request, res: Response): void {
    res.type('text/plain').send(
        `User-agent: *\nAllow: /\nSitemap: ${siteUrl()}/sitemap.xml\n`
    );
}

function sendNotFound(_req: Request, res: Response): void {
    res.status(404).render('pages/not-found', {
        title: `${res.locals.t('notFound.title')} · {{PROJECT_NAME}}`,
        noindex: true,
        localeOptions: localeOptions('/', res.locals.locale)
    });
}

function answerError(
    err: unknown, req: Request, res: Response, _next: NextFunction
): void {
    console.error(`[site] ${req.method} ${req.path} failed`, err);
    res.status(500).type('text/plain').send('Internal Server Error');
}

export default function createApp(): Express {
    const app = express();
    app.disable('x-powered-by');
    app.set('view engine', 'ejs');
    app.set('views', path.join(import.meta.dirname, 'views'));

    app.use(requestLogger);
    app.use(publicFiles());
    app.use(setSecurityPolicy);
    app.use(cookieParser());
    app.use(localeMiddleware);
    app.use(setPageData());

    app.get(PUBLIC_PATHS, preferLocale);
    app.get('/', (_req, res) => res.render('pages/home'));
    app.get('/privacy', legalPage('privacy'));
    app.get('/terms', legalPage('terms'));
    for (const [from, to] of Object.entries(MOVED)) {
        app.get(from, (_req, res) => res.redirect(301, res.locals.hrefFor(to)));
    }
    app.get('/sitemap.xml', sendSitemap);
    app.get('/robots.txt', sendRobots);

    app.use(sendNotFound);
    app.use(answerError);
    return app;
}
