import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import express from 'express';
import multer from 'multer';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import createSiteApp from '#apps/site-api/create-app.js';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import { AppError } from '#core/errors.js';
import { loadConfig } from '#core/config.js';
import { REDACTED } from '#core/redact.js';
import contextMiddleware from '#apps-shared/middlewares/context.js';
import errorHandler from '#apps-shared/middlewares/error-handler.js';
import requestLogger from '#apps-shared/middlewares/request-logger.js';
import { DEFAULT_LOCALE, LOCALES, translator }
    from '#i18n/index.js';
import { createUser, deleteAfterTests, PASSWORD, testEmail }
    from '#tests/helpers.js';

const app = createApp();

async function login(email: string, password = PASSWORD) {
    return request(app).post('/api/login').send({ email, password });
}

function bearer(token: string): [string, string] {
    return ['Authorization', `Bearer ${token}`];
}

test('status: both APIs answer when the database does', async () => {
    const api = await request(app).get('/api/status');
    assert.equal(api.status, 200);
    assert.deepEqual(api.body, { ok: true });

    const site = await request(createSiteApp()).get('/site/health');
    assert.equal(site.status, 200);
    assert.equal(site.body.ok, true);
});

test('status: 503 when the database is down', async () => {
    const down = createApp({
        createContext: locale => Object.assign(new Context(locale), {
            pingDatabase: async () => {
                throw new AppError('databaseDown', 503);
            }
        })
    });
    const res = await request(down).get('/api/status');
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'databaseDown');
});

test('headers: hardened, and CORS only for the allowed origins', async () => {
    const [allowed = ''] = loadConfig().corsOrigins;
    assert.ok(allowed);
    const res = await request(app).get('/api/status').set('Origin', allowed);

    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.equal(res.headers['referrer-policy'], 'no-referrer');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['access-control-allow-origin'], allowed);

    const other = await request(app).get('/api/status')
        .set('Origin', 'https://evil.example');
    assert.equal(other.headers['access-control-allow-origin'], undefined);
});

test('log: a preflight that CORS answers is a line too', async t => {
    const log = t.mock.method(console, 'log', () => {});
    const [origin = ''] = loadConfig().corsOrigins;
    const res = await request(app).options('/api/login')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');
    assert.equal(res.status, 204);
    assert.ok(log.mock.calls.some(({ arguments: [line] }) =>
        /OPTIONS \/api\/login : http=204/.test(String(line))));
});

test('log: a client that leaves before the answer is a line too', async t => {
    const log = t.mock.method(console, 'log', () => {});
    const slow = express();
    slow.use(requestLogger);
    slow.get('/slow', () => {});
    const server = slow.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const asked = http.get({ host: '127.0.0.1', port, path: '/slow' });
    asked.on('error', () => {});
    await once(server, 'request');
    asked.destroy();
    const until = Date.now() + 5000;
    while (!log.mock.callCount() && Date.now() < until) {
        await sleep(5);
    }
    assert.match(
        String(log.mock.calls[0]?.arguments[0]), /GET \/slow : closed \d+ms/
    );
});

test('log: every line of a request has the id its answer gives', async t => {
    const lines: string[] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
        t.mock.method(console, level, (line: string) => lines.push(line));
    }
    const [one, other] = await Promise.all([1, 2].map(n =>
        request(app).post('/api/login').send({ email: `not-an-email-${n}` })));
    await new Promise(resolve => setImmediate(resolve));

    const id = one?.headers['x-request-id'] ?? '';
    assert.match(id, /^[\da-f]{8}$/);
    assert.notEqual(id, other?.headers['x-request-id']);
    const mine = lines.filter(line => line.includes(` r=${id} `));
    assert.equal(mine.length, 2, lines.join('\n'));
    assert.match(mine.join('\n'), /\{route\} [\s\S]*\/api\/login : http=400/);
});

test('auth: signup, login and the signed-in user', async () => {
    const email = testEmail();
    const signup = await request(app).post('/api/signup')
        .send({ email, password: PASSWORD, name: 'Ana' });
    assert.equal(signup.status, 200);
    deleteAfterTests(signup.body.user.id);

    const res = await login(email);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, email);
    assert.ok(res.body.refreshToken);
    assert.equal(res.headers['set-cookie'], undefined);

    const me = await request(app).get('/api/auth')
        .set(...bearer(res.body.token));
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, email);

    const refreshed = await request(app).post('/api/auth/refresh')
        .send({ refreshToken: res.body.refreshToken });
    assert.equal(refreshed.status, 200);

    const rows = await db.knex('refresh_tokens')
        .where({ user_id: signup.body.user.id })
        .pluck('token_hash');
    assert.ok(rows.length > 0);
    assert.ok(!rows.includes(refreshed.body.refreshToken));
});

test('auth: a wrong password is a translated 401', async () => {
    const user = await createUser();

    for (const locale of LOCALES) {
        const res = await request(app).post('/api/login')
            .set('Accept-Language', locale)
            .send({ email: user.email, password: 'wrong-password' });
        assert.equal(res.status, 401);
        assert.deepEqual(res.body, {
            ok: false,
            code: 'credentialsInvalid',
            message: translator(locale)('errors.credentialsInvalid')
        });
    }
});

test('permissions: admin routes need a login and the admin role', async () => {
    const anonymous = await request(app).get('/api/admin/users');
    assert.equal(anonymous.status, 401);

    const user = await createUser();
    const { body } = await login(user.email);
    const denied = await request(app).get('/api/admin/users')
        .set(...bearer(body.token));
    assert.equal(denied.status, 403);
    assert.equal(denied.body.code, 'adminRequired');

    const admin = await createUser('admin');
    const adminLogin = await login(admin.email);
    const allowed = await request(app).get('/api/admin/users')
        .set(...bearer(adminLogin.body.token));
    assert.equal(allowed.status, 200);
});

test('sessions: changing the password ends the other ones', async () => {
    const user = await createUser();
    const phone = (await login(user.email)).body;
    const laptop = (await login(user.email)).body;

    await new Promise(resolve => setTimeout(resolve, 1100));

    const changed = await request(app).post('/api/user/change-password')
        .set(...bearer(laptop.token))
        .send({
            current_password: PASSWORD,
            new_password: 'another-password',
            refreshToken: laptop.refreshToken
        });
    assert.equal(changed.status, 200);

    const status = async (token: string) => (
        await request(app).get('/api/auth').set(...bearer(token))
    ).status;
    const refresh = async (refreshToken: string) => (
        await request(app).post('/api/auth/refresh').send({ refreshToken })
    ).status;

    assert.equal(await status(phone.token), 401);
    assert.equal(await status(laptop.token), 401);
    assert.equal(await status(changed.body.token), 200);
    assert.equal(await refresh(phone.refreshToken), 401);
    assert.equal(await refresh(laptop.refreshToken), 200);
});

test('sessions: resetting the password ends all of them', async () => {
    const user = await createUser();
    const session = (await login(user.email)).body;
    await new Promise(resolve => setTimeout(resolve, 1100));

    const token = crypto.randomBytes(32).toString('hex');
    await db.knex('password_reset_tokens').insert({
        user_id: user.id,
        token_hash: crypto.createHash('sha256').update(token).digest('hex'),
        expires_at: new Date(Date.now() + 60000)
    });

    const reset = await request(app).post(`/api/reset-password/${token}`)
        .send({ password: 'brand-new-password' });
    assert.equal(reset.status, 200);

    const me = await request(app).get('/api/auth')
        .set(...bearer(session.token));
    assert.equal(me.status, 401);
    const refreshed = await request(app).post('/api/auth/refresh')
        .send({ refreshToken: session.refreshToken });
    assert.equal(refreshed.status, 401);

    assert.equal((await login(user.email)).status, 401);
    assert.equal(
        (await login(user.email, 'brand-new-password')).status, 200
    );
    const again = await request(app).post(`/api/reset-password/${token}`)
        .send({ password: 'one-more-password' });
    assert.equal(again.status, 404);
});

test('errors: a body over the limit is a 413, bad JSON a 400', async () => {
    const big = await request(app).post('/api/login')
        .send({ email: 'a@b.co', password: 'x'.repeat(11 * 1024 * 1024) });
    assert.equal(big.status, 413);
    assert.equal(big.body.code, 'payloadTooLarge');
    assert.equal(
        big.body.message,
        translator(DEFAULT_LOCALE)('errors.payloadTooLarge')
    );

    const broken = await request(app).post('/api/login')
        .set('Content-Type', 'application/json')
        .send('{"email":');
    assert.equal(broken.status, 400);
    assert.equal(broken.body.code, 'bodyInvalid');

    for (const [header, value] of [
        ['Content-Type', 'application/json; charset=bogus'],
        ['Content-Encoding', 'bogus'],
        ['Content-Encoding', 'gzip']
    ] as const) {
        const unreadable = await request(app).post('/api/login')
            .set('Content-Type', 'application/json')
            .set(header, value)
            .send('{"email":"a@b.co"}');
        assert.equal(unreadable.status, 400, value);
        assert.equal(unreadable.body.code, 'bodyInvalid');
    }
});

test('errors: a file over the limit is a 413', async () => {
    const uploads = express();
    uploads.use(contextMiddleware);
    uploads.post(
        '/upload',
        multer({ limits: { fileSize: 10 } }).single('file'),
        (_req, res) => {
            res.json({ ok: true });
        }
    );
    uploads.use(errorHandler);

    const res = await request(uploads).post('/upload')
        .attach('file', Buffer.alloc(1024), 'big.bin');
    assert.equal(res.status, 413);
    assert.equal(res.body.code, 'fileTooLarge');
});

test('logs: tokens in the URL never reach them', async t => {
    const lines: string[] = [];
    function capture(...args: unknown[]) {
        lines.push(args.join(' '));
    }
    for (const level of ['log', 'warn', 'error', 'debug'] as const) {
        t.mock.method(console, level, capture);
    }

    const token = crypto.randomBytes(32).toString('hex');
    await request(app).get(`/api/reset-password/${token}`);
    await request(app).post(`/api/reset-password/${token}?token=${token}`)
        .send({ password: 'x' });
    await new Promise(resolve => setImmediate(resolve));

    const logged = lines.join('\n');
    assert.ok(!logged.includes(token), logged);
    assert.ok(
        logged.includes(`/api/reset-password/${REDACTED}?token=${REDACTED}`),
        logged
    );
});
