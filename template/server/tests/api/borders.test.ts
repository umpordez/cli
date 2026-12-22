import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#api/create-app.js';
import createSiteApp from '#root/apps/site-api/create-app.js';
import { loadConfig } from '#core/config.js';
import { createUser, PASSWORD } from '#tests/helpers.js';

const app = createApp();
const [ORIGIN = ''] = loadConfig().corsOrigins;

async function tokenOf(role: 'user' | 'admin'): Promise<[string, string]> {
    const user = await createUser(role);
    const { body } = await request(app).post('/api/login')
        .send({ email: user.email, password: PASSWORD });
    return ['Authorization', `Bearer ${body.token}`];
}

test('lists: a repeated or absurd parameter is a 400, not a 500', async () => {
    const auth = await tokenOf('admin');
    const list = (query: string) =>
        request(app).get(`/api/admin/users?${query}`).set(...auth);

    assert.equal((await list('page=2&limit=5&search=ana')).status, 200);
    assert.equal((await list('')).status, 200);

    for (const query of [
        'search=a&search=b',
        'page=0',
        'page=abc',
        'limit=1000',
        `search=${'x'.repeat(201)}`
    ]) {
        const res = await list(query);
        assert.equal(res.status, 400, query);
        assert.equal(res.body.code, 'fieldInvalid', query);
    }
});

test('ids: what is not a UUID is a 400, not a 500', async () => {
    const admin = await tokenOf('admin');
    const user = await tokenOf('user');

    const update = await request(app).post('/api/admin/users/42')
        .set(...admin).send({ name: 'Ana', email: 'ana@test.local' });
    assert.equal(update.status, 400);
    assert.equal(update.body.code, 'idInvalid');

    const remove = await request(app)
        .delete("/api/admin/users/1'%20OR%20'1'='1").set(...admin);
    assert.equal(remove.status, 400);

    const account = await request(app).get('/api/account/mine/members')
        .set(...user);
    assert.equal(account.status, 400);
    assert.equal(account.body.code, 'accountIdRequired');

    const me = await request(app).get('/api/auth?account=mine').set(...user);
    assert.equal(me.status, 400);

    const token = await request(app).post('/api/reset-password/..%2F..')
        .send({ password: 'brand-new-password' });
    assert.equal(token.status, 400);
});

test('fields: a name or a password has a maximum', async () => {
    const signup = (body: object) => request(app).post('/api/signup').send({
        email: 'long@test.local', password: PASSWORD, name: 'Ana', ...body
    });

    assert.equal((await signup({ name: 'x'.repeat(256) })).status, 400);
    assert.equal((await signup({ password: 'x'.repeat(73) })).status, 400);
    assert.equal(
        (await signup({ email: `${'x'.repeat(250)}@test.local` })).status,
        400
    );
});

test('origin: a write from another site is refused', async () => {
    const write = (origin?: string) => {
        const req = request(app).post('/api/login')
            .send({ email: 'nobody@test.local', password: 'wrong-password' });
        return origin ? req.set('Origin', origin) : req;
    };

    const foreign = await write('https://evil.example');
    assert.equal(foreign.status, 403);
    assert.equal(foreign.body.code, 'originNotAllowed');

    const subdomain = await write(ORIGIN.replace('://', '://evil.'));
    assert.equal(subdomain.status, 403);

    assert.equal((await write(ORIGIN)).status, 401);
    assert.equal((await write()).status, 401);

    const read = await request(app).get('/api/status')
        .set('Origin', 'https://evil.example');
    assert.equal(read.status, 200);

    const site = await request(createSiteApp()).post('/site/nothing-here')
        .set('Origin', 'https://evil.example');
    assert.equal(site.status, 403);
});

test('bodies: JSON only, 100 kB, and 1 MB where a route asks', async () => {
    const form = await request(app).post('/api/login')
        .type('form').send({ email: 'a@test.local', password: PASSWORD });
    assert.equal(form.status, 400);

    const big = await request(app).post('/api/login')
        .send({ email: 'a@test.local', password: 'x'.repeat(150 * 1024) });
    assert.equal(big.status, 413);

    const events = (bytes: number) => ({
        events: [{
            kind: 'steps',
            occurredAt: new Date().toISOString(),
            payload: { note: 'x'.repeat(bytes) }
        }]
    });
    const anonymous = await request(app).post('/api/health/sync')
        .send(events(10));
    assert.equal(anonymous.status, 401);

    const auth = await tokenOf('user');
    const sync = (bytes: number) =>
        request(app).post('/api/health/sync').set(...auth).send(events(bytes));
    assert.equal((await sync(300 * 1024)).status, 200);
    assert.equal((await sync(2 * 1024 * 1024)).status, 413);
});
