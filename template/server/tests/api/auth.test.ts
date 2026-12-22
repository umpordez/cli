import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import createApp from '#api/create-app.js';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import { loadConfig } from '#core/config.js';
import { createUser, deleteAfterTests, PASSWORD, testEmail }
    from '#tests/helpers.js';

const app = createApp();
const [ORIGIN = ''] = loadConfig().corsOrigins;
const SECRET = process.env.JWT_TOKEN_SECRET as string;

function bearer(token: string): [string, string] {
    return ['Authorization', `Bearer ${token}`];
}

async function signup(email: string, name = 'Ana') {
    const res = await request(app).post('/api/signup')
        .send({ email, password: PASSWORD, name });
    if (res.body.user) {
        deleteAfterTests(res.body.user.id);
    }
    return res;
}

async function login(email: string, password = PASSWORD) {
    return request(app).post('/api/login').send({ email, password });
}

function loggedLinks(t: TestContext): () => string[] {
    const lines: string[] = [];
    t.mock.method(console, 'warn', (...args: unknown[]) => {
        lines.push(args.join(' '));
    });
    return () => lines.flatMap(line =>
        line.match(/http\S+\/(?:recover|verify)\/[0-9a-f]+/g) ?? []
    );
}

function tokenOf(link: string | undefined): string {
    return link?.split('/').pop() ?? '';
}

async function verifiedOn(userId: string): Promise<Date | null> {
    const row = await db.knex('users').where({ id: userId }).first();
    return row.utc_email_verified_on;
}

test('signup: an email in use is a conflict, and joins nothing', async () => {
    const email = testEmail();
    const first = await signup(email);
    assert.equal(first.status, 200);

    const again = await signup(email.toUpperCase(), 'Someone else');
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'emailInUse');
    assert.equal(again.body.existingUser, undefined);

    const accounts = await db.knex('user_in_accounts')
        .where({ user_id: first.body.user.id });
    assert.equal(accounts.length, 1);
});

test('signup: the email is verified by its link, once', async t => {
    const links = loggedLinks(t);
    const { body } = await signup(testEmail());
    assert.equal(await verifiedOn(body.user.id), null);

    const [link] = links();
    assert.match(link ?? '', /\/verify\//);

    const verified = await request(app)
        .post(`/api/verify-email/${tokenOf(link)}`);
    assert.equal(verified.status, 200);
    assert.ok(await verifiedOn(body.user.id));

    const again = await request(app)
        .post(`/api/verify-email/${tokenOf(link)}`);
    assert.equal(again.status, 404);

    const asReset = await request(app)
        .post(`/api/reset-password/${tokenOf(link)}`)
        .send({ password: 'brand-new-password' });
    assert.equal(asReset.status, 404);
});

test('login: an unknown email and a wrong password look the same', async () => {
    const user = await createUser();
    const wrong = await login(user.email, 'wrong-password');
    const unknown = await login(testEmail(), 'wrong-password');

    assert.equal(wrong.status, 401);
    assert.deepEqual(unknown.body, wrong.body);
});

test('forgot-password: the same answer for an unknown email', async t => {
    const links = loggedLinks(t);
    const user = await createUser();

    const known = await request(app).post('/api/forgot-password')
        .send({ email: user.email });
    const unknown = await request(app).post('/api/forgot-password')
        .send({ email: testEmail() });

    assert.equal(known.status, 200);
    assert.deepEqual(unknown.body, known.body);
    assert.equal(links().length, 1);
});

test('tokens: only HS256 with a user id passes', async () => {
    const user = await createUser();
    const me = async (token: string) => (
        await request(app).get('/api/auth').set(...bearer(token))
    ).status;

    const sign = (payload: object, options: jwt.SignOptions) =>
        jwt.sign(payload, SECRET, { expiresIn: 60, ...options });

    assert.equal(
        await me(sign({ user_id: user.id }, { algorithm: 'HS256' })), 200
    );
    assert.equal(
        await me(sign({ user_id: user.id }, { algorithm: 'HS512' })), 401
    );
    assert.equal(
        await me(sign({ user_id: user.id }, { algorithm: 'none' })), 401
    );
    assert.equal(
        await me(sign({ user_id: { id: user.id } }, {})), 401
    );
    assert.equal(await me(sign({ id: user.id }, {})), 401);
});

test('refresh: a token used twice at once passes only once', async () => {
    const user = await createUser();
    const { refreshToken } = (await login(user.email)).body;

    const answers = await Promise.all([1, 2, 3].map(() =>
        request(app).post('/api/auth/refresh').send({ refreshToken })
    ));
    const statuses = answers.map(res => res.status).sort();
    assert.deepEqual(statuses, [200, 401, 401]);

    const rows = await db.knex('refresh_tokens').where({ user_id: user.id });
    assert.equal(rows.length, 1);
});

test('browser: the session is two cookies, never a token in JSON', async () => {
    const user = await createUser();
    const agent = request.agent(app);

    const res = await agent.post('/api/login').set('Origin', ORIGIN)
        .send({ email: user.email, password: PASSWORD });
    assert.equal(res.status, 200);
    assert.equal(res.body.token, undefined);
    assert.equal(res.body.refreshToken, undefined);

    const cookies = String(res.headers['set-cookie']);
    assert.match(cookies, /auth_token=[^;]+; Max-Age=3600; Path=\//);
    assert.match(cookies, /refresh_token=[^;]+; Max-Age=\d+; Path=\/api;/);
    assert.equal(cookies.match(/HttpOnly/g)?.length, 2);

    assert.equal((await agent.get('/api/auth')).status, 200);

    const refreshed = await agent.post('/api/auth/refresh')
        .set('Origin', ORIGIN);
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.body.token, undefined);
    assert.match(String(refreshed.headers['set-cookie']), /refresh_token=/);

    const sessions = () => db.knex('refresh_tokens')
        .where({ user_id: user.id });
    assert.equal((await sessions()).length, 1);

    const out = await agent.post('/api/logout').set('Origin', ORIGIN);
    assert.equal(out.status, 200);
    assert.equal((await sessions()).length, 0);
    assert.equal((await agent.get('/api/auth')).status, 401);
});

test('profile: a new email needs the password and a new proof', async t => {
    const links = loggedLinks(t);
    const user = await createUser();
    await db.knex('users').where({ id: user.id })
        .update({ utc_email_verified_on: new Date() });
    const { token } = (await login(user.email)).body;
    const email = testEmail();

    const update = (body: object) => request(app)
        .post('/api/user/update-profile').set(...bearer(token)).send(body);

    assert.equal((await update({ name: 'Ana', email })).status, 400);
    assert.equal((await update({
        name: 'Ana', email, current_password: 'wrong-password'
    })).status, 400);
    const renamed = await update({ name: 'Bia', email: user.email });
    assert.equal(renamed.status, 200);
    assert.ok(await verifiedOn(user.id));

    const changed = await update({
        name: 'Bia', email, current_password: PASSWORD
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.user.email, email);
    assert.equal(changed.body.user.email_verified, false);
    assert.match(links()[0] ?? '', /\/verify\//);
});

test('members: an invite sets no password, the invited one does', async t => {
    const links = loggedLinks(t);
    const owner = await signup(testEmail());
    const accountId = owner.body.account.id;
    const email = testEmail();

    const added = await request(app)
        .post(`/api/account/${accountId}/members`)
        .set(...bearer(owner.body.token))
        .send({ email, role: 'user', name: 'Bia', password: PASSWORD });
    assert.equal(added.status, 200);
    assert.equal(added.body.member.invited, true);
    deleteAfterTests(added.body.member.id);

    assert.equal((await login(email)).status, 401);
    const invited = await db.knex('users').where({ email }).first();
    assert.equal(invited.password_hash, null);
    assert.equal(invited.utc_email_verified_on, null);

    const link = links().find(url => url.includes('/recover/'));
    const reset = await request(app)
        .post(`/api/reset-password/${tokenOf(link)}`)
        .send({ password: 'chosen-password' });
    assert.equal(reset.status, 200);
    assert.equal((await login(email, 'chosen-password')).status, 200);
    assert.ok(await verifiedOn(invited.id));
});

test('members: the last owner stays an owner', async () => {
    const owner = await signup(testEmail());
    const accountId = owner.body.account.id;
    const setRole = (userId: string, role: string) => request(app)
        .post(`/api/account/${accountId}/members/${userId}`)
        .set(...bearer(owner.body.token))
        .send({ role });

    const alone = await setRole(owner.body.user.id, 'manager');
    assert.equal(alone.status, 403);
    assert.equal(alone.body.code, 'memberLastOwner');

    const second = await createUser();
    await new Context().account.addMember(
        accountId,
        { email: second.email, role: 'owner' },
        { name: 'Ana', role: 'owner' }
    );
    assert.equal((await setRole(owner.body.user.id, 'manager')).status, 200);
    assert.equal((await setRole(second.id, 'user')).status, 403);
});

test('oauth: an unproved email loses its password when linked', async () => {
    const context = new Context();
    const planted = await createUser();
    const session = (await login(planted.email)).body;
    await new Promise(resolve => setTimeout(resolve, 1100));

    const linked = await context.auth.findOrCreateOAuthUser({
        provider: 'google',
        providerUserId: `google-${planted.id}`,
        email: planted.email
    });
    assert.equal(linked.id, planted.id);
    assert.equal((await login(planted.email)).status, 401);
    assert.ok(await verifiedOn(planted.id));

    const me = await request(app).get('/api/auth')
        .set(...bearer(session.token));
    assert.equal(me.status, 401);
    const refreshed = await request(app).post('/api/auth/refresh')
        .send({ refreshToken: session.refreshToken });
    assert.equal(refreshed.status, 401);
});

test('oauth: a proved email keeps its password when linked', async () => {
    const context = new Context();
    const user = await createUser();
    await db.knex('users').where({ id: user.id })
        .update({ utc_email_verified_on: new Date() });

    await context.auth.findOrCreateOAuthUser({
        provider: 'apple',
        providerUserId: `apple-${user.id}`,
        email: user.email
    });
    assert.equal((await login(user.email)).status, 200);
});
