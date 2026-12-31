import assert from 'node:assert';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { z } from 'zod';
import { renderEmail } from '#core/email.js';
import { ConflictError } from '#core/errors.js';
import { DEFAULT_LOCALE, LOCALES, translator } from '#i18n/index.js';
import contextMiddleware from '#apps-shared/middlewares/context.js';
import errorHandler from '#apps-shared/middlewares/error-handler.js';
import { emailField } from '#apps-shared/schemas.js';
import { buildHandler } from '#apps-shared/utils.js';

describe('[i18n] errors', () => {
    let server: Server;

    before(() => {
        const app = express();
        app.use(contextMiddleware);
        app.get('/conflict', buildHandler(async () => {
            throw new ConflictError('emailInUse');
        }));
        app.get('/zod', buildHandler(async () => {
            z.object({ email: emailField }).parse({ email: 'x' });
        }));
        app.get('/bug', buildHandler(async () => {
            throw new Error('secret detail');
        }));
        app.use(errorHandler);
        server = app.listen(0);
    });
    after(() => server.close());

    async function get(path: string, locale?: string) {
        const { port } = server.address() as AddressInfo;
        const res = await fetch(`http://localhost:${port}${path}`, {
            headers: locale ? { 'Accept-Language': locale } : {}
        });
        const body = await res.json() as {
            message: string;
            errors?: { field: string }[];
        };
        return { status: res.status, body };
    }

    it('answers in the language of the request', async () => {
        for (const locale of LOCALES) {
            const t = translator(locale);
            assert.deepEqual(await get('/conflict', locale), {
                status: 409,
                body: {
                    ok: false,
                    code: 'emailInUse',
                    message: t('errors.emailInUse')
                }
            });
            const { status, body } = await get('/zod', locale);
            assert.equal(status, 400);
            assert.equal(body.message, t('errors.emailInvalid'));
            assert.equal(body.errors?.[0]?.field, 'email');
        }
    });

    it('falls back to the default and hides internal errors', async () => {
        const { status, body } = await get('/bug', 'xx');
        assert.equal(status, 500);
        assert.equal(
            body.message, translator(DEFAULT_LOCALE)('errors.internal')
        );
    });
});

describe('[i18n] emails', () => {
    it('renders every language and escapes the user name', () => {
        for (const locale of LOCALES) {
            const html = renderEmail('forgetPassword', {
                user: { name: '<b>Ana</b>' },
                linkUrl: 'https://example.com/recover/abc'
            }, locale);
            const t = translator(locale);
            assert.ok(html.includes(`lang="${locale}"`));
            assert.ok(html.includes(t('emails.forgetPassword.button')));
            assert.ok(html.includes('&lt;b&gt;Ana&lt;/b&gt;'));
            assert.ok(html.includes('https://example.com/recover/abc'));
        }
    });
});
