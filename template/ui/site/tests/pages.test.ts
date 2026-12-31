import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES, localePath, resources } from '../i18n/index.js';
import { Visitor } from './visitor.js';

process.env.SITE_URL = 'https://site.test';

const visitor = await Visitor.arrive();
const PAGES = ['/', '/privacy', '/terms'];
const everyPage = LOCALES.flatMap(locale => PAGES.map(page => ({
    locale, page, path: localePath(page, locale)
})));

function keysOf(texts: object, prefix = ''): string[] {
    return Object.entries(texts).flatMap(([name, value]) =>
        typeof value === 'object' && value !== null
            ? keysOf(value, `${prefix}${name}.`)
            : [`${prefix}${name}`]
    );
}

function linksIn(html: string): string[] {
    return [...html.matchAll(/(?:href|src)="([/#][^"]*)"/g)]
        .map(([, link = '']) => link.replaceAll('&amp;', '&'))
        .filter(link => !link.startsWith('/css/'));
}

test('pages: each one opens in its language, with every text', async () => {
    for (const { locale, path } of everyPage) {
        const res = await visitor.open(path);
        assert.equal(res.status, 200, path);
        const html = await res.text();
        assert.ok(html.includes(`<html lang="${locale}"`), path);
        assert.match(html, /<title>[^<]+<\/title>/, path);
        const untranslated = keysOf(resources[locale].translation)
            .filter(key => html.includes(`>${key}<`));
        assert.deepEqual(untranslated, [], path);
    }
});

test('pages: a search engine finds each language of a page', async () => {
    for (const { page, path } of everyPage) {
        const html = await visitor.read(path);
        assert.ok(
            html.includes(`rel="canonical" href="https://site.test${path}"`),
            path
        );
        for (const other of LOCALES) {
            const url = `https://site.test${localePath(page, other)}`;
            assert.ok(html.includes(`hreflang="${other}" href="${url}"`), url);
        }
    }
    const sitemap = await visitor.read('/sitemap.xml');
    const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
        .map(([, url]) => url);
    assert.deepEqual(
        listed.sort(),
        everyPage.map(({ path }) => `https://site.test${path}`).sort()
    );
    assert.match(
        await visitor.read('/robots.txt'),
        /^Sitemap: https:\/\/site\.test\/sitemap\.xml$/m
    );
});

test('links: every one of every page leads somewhere', async () => {
    const ids = new Map<string, string>();
    for (const { path } of everyPage) {
        const html = await visitor.read(path);
        const links = linksIn(html);
        assert.ok(links.length, path);
        for (const link of links) {
            const [target, hash] = link.split('#');
            const at = target || path;
            if (!ids.has(at)) {
                const res = await visitor.open(at);
                assert.ok(res.status < 400, `${path}: ${link}`);
                ids.set(at, await res.text());
            }
            assert.ok(
                !hash || ids.get(at)?.includes(`id="${hash}"`),
                `${path}: ${link}`
            );
        }
    }
});

test('not found: a 404 that no search engine keeps', async () => {
    const res = await visitor.open('/no-such-page');
    assert.equal(res.status, 404);
    assert.match(await res.text(), /name="robots" content="noindex/);
});

test('addresses: the old ones and a last slash go to the page', async () => {
    const moved = {
        '/privacidade': '/privacy',
        '/termos': '/terms',
        '/privacy/': '/privacy',
        '/terms/?from=mail': '/terms?from=mail'
    };
    for (const [from, to] of Object.entries(moved)) {
        const res = await visitor.open(from);
        assert.equal(res.status, 301, from);
        assert.equal(res.headers.get('location'), to, from);
    }
});

test('headers: only what is ours runs in a page', async () => {
    const { headers } = await visitor.open('/');
    const policy = headers.get('content-security-policy') ?? '';
    assert.match(policy, /script-src 'self'(;|$)/);
    assert.match(policy, /object-src 'none'/);
    assert.equal(headers.get('x-powered-by'), null);
});
