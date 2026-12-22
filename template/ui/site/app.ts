import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RequestHandler } from 'express';
import {
    localeMiddleware,
    localeOptions,
    localePath,
    siteUrl,
    LOCALES
} from './i18n/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const port = parseInt(process.env.PORT || '{{SITE_PORT}}', 10);
const isProduction = process.env.NODE_ENV === 'production';
const publicDir = path.join(__dirname, 'public');

app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Changes when the CSS is rebuilt. A URL that carries it (`?v=`) can
// stay in the browser for a year; every other file is checked again
// after a day.
const cssFile = path.join(publicDir, 'css/output.css');
const assetVersion = fs.existsSync(cssFile)
    ? Math.round(fs.statSync(cssFile).mtimeMs).toString(36)
    : '0';

app.use(express.static(publicDir, {
    maxAge: isProduction ? '1d' : 0,
    // Without this '/css' and '/css/' would redirect to each other,
    // since localeMiddleware removes the slash at the end.
    redirect: false,
    setHeaders: res => {
        if (isProduction && res.req.query.v) {
            res.setHeader(
                'Cache-Control', 'public, max-age=31536000, immutable'
            );
        }
    }
}));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// The icon is drawn from the project's color and first letter:
// views/icon.ejs. Replace both routes with a file in public/ once
// there is a logo.
app.get('/favicon.svg', (_req, res) => {
    res.type('image/svg+xml')
        .set('Cache-Control', 'public, max-age=86400')
        .render('icon');
});
app.get('/favicon.ico', (_req, res) => {
    res.redirect(301, '/favicon.svg');
});

// Before the routes: it strips the language prefix from req.url.
app.use(localeMiddleware);

// Store listings of the mobile app, set in .env once it is live. With
// them the pages get the store buttons and, on the iPhone, Safari's
// Smart App Banner. The Apple link has no country on purpose: it
// sends each visitor to their own store.
const appStoreId = /^\d+$/.test(process.env.APP_STORE_ID ?? '')
    ? process.env.APP_STORE_ID
    : '';
const playStoreId = /^[\w.]+$/.test(process.env.PLAY_STORE_ID ?? '')
    ? process.env.PLAY_STORE_ID
    : '';

// App-wide locals available in every template.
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

// Shown at the top of the legal pages. Change it whenever their text
// in i18n/locales/ changes: both stores expect a dated policy.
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

// Pages — add new ones below. Each renders a single template, in
// every language.
app.get('/', (_req, res) => {
    res.render('pages/home');
});
// `/privacy` is the address to give the app stores: it never changes
// and answers in the default language.
app.get('/privacy', legalPage('privacy'));
app.get('/terms', legalPage('terms'));
//
//   app.get('/pricing', (_req, res) => res.render('pages/pricing'));
//   app.get('/contact', (_req, res) => res.render('pages/contact'));

// Addresses these pages had before, kept so old links still arrive.
const MOVED: Record<string, string> = {
    '/privacidade': '/privacy',
    '/termos': '/terms'
};

for (const [from, to] of Object.entries(MOVED)) {
    app.get(from, (_req, res) => {
        res.redirect(301, res.locals.hrefFor(to));
    });
}

// Per-locale sitemap. Lists every page in every supported locale so
// search engines discover both versions of every URL. Update the
// `paths` array whenever you add a public page above.
const PUBLIC_PATHS = ['/', '/privacy', '/terms'];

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

// robots.txt — points at the sitemap so crawlers find it.
app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
        `User-agent: *\nAllow: /\nSitemap: ${siteUrl()}/sitemap.xml\n`
    );
});

// 404 — render the not-found template in the requested locale.
app.use((_req, res) => {
    res.status(404).render('pages/not-found', {
        title: `${res.locals.t('notFound.title')} · {{PROJECT_NAME}}`,
        noindex: true,
        // This page exists in no language: the menu goes home.
        localeOptions: localeOptions('/', res.locals.locale)
    });
});

app.listen(port, () => {
    console.log(`Site running on http://localhost:${port}`);
});
