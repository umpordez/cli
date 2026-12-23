import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#root/apps/mcp/create-app.js';
import createApi from '#api/create-app.js';
import { loadConfig } from '#core/config.js';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import { createUser, PASSWORD } from '#tests/helpers.js';
import { callName, oneLine } from '#root/apps/mcp/runtime/request-log.js';
import { makeToken } from './helpers.js';

const app = createApp();
const api = createApi();

const PING = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };

function ask(token?: string, to = app) {
    const req = request(to).post('/mcp')
        .set('Accept', 'application/json, text/event-stream');
    return (token ? req.set('Authorization', `Bearer ${token}`) : req)
        .send(PING);
}

async function login(email: string): Promise<string> {
    const { body } = await request(api).post('/api/login')
        .send({ email, password: PASSWORD });
    return body.token;
}

test('mcp: health answers, and only POST has something to say', async () => {
    const health = await request(app).get('/health');
    assert.equal(health.status, 200);
    const get = await request(app).get('/mcp');
    assert.equal(get.status, 405);
    assert.equal(get.headers.allow, 'POST');
});

test('mcp: a login neither opens it, nor the other way round', async () => {
    const user = await createUser();
    const session = await login(user.email);
    const token = await makeToken(user.id);
    assert.equal((await ask(token)).status, 200);

    for (const res of [
        await ask(),
        await ask(session),
        await ask(`mcp_${'0'.repeat(64)}`),
        await request(app).post('/mcp')
            .set('Cookie', `auth_token=${session}`).send(PING),
        await request(app).post('/mcp')
            .set('Cookie', `auth_token=${token}`).send(PING),
        await request(app).post(`/mcp?token=${token}`).send(PING)
    ]) {
        assert.equal(res.status, 401);
        assert.equal(res.body.code, 'unauthorized');
        assert.equal(res.headers['www-authenticate'], 'Bearer');
    }
    const me = await request(api).get('/api/auth')
        .set('Authorization', `Bearer ${token}`);
    assert.equal(me.status, 401);
});

test('mcp: no browser page gets in, not even one of ours', async () => {
    const token = await makeToken((await createUser()).id);
    for (const origin of [
        'https://evil.example', ...loadConfig().corsOrigins
    ]) {
        const res = await ask(token).set('Origin', origin);
        assert.equal(res.status, 403);
        assert.equal(res.headers['access-control-allow-origin'], undefined);
    }
});

test('mcp: a body that is too long is a 413', async () => {
    const token = await makeToken((await createUser()).id);
    const res = await request(app).post('/mcp')
        .set('Authorization', `Bearer ${token}`)
        .send({ ...PING, params: { x: 'x'.repeat(150 * 1024) } });
    assert.equal(res.status, 413);
});

test('tokens: expired, revoked or older than a password end', async () => {
    const user = await createUser();
    const { mcpToken } = new Context();

    const expired = await makeToken(user.id);
    await db.knex('mcp_tokens').where({ user_id: user.id })
        .update({ expires_at: new Date(Date.now() - 1000) });
    assert.equal((await ask(expired)).status, 401);

    const { token, mcpToken: { id } } = await mcpToken.create(
        user.id, { name: 'Test', days: 30, canWrite: false }
    );
    assert.equal((await ask(token)).status, 200);
    await mcpToken.revoke(user.id, id);
    assert.equal((await ask(token)).status, 401);

    const before = await makeToken(user.id);
    await new Context().auth.revokeSessions(user.id);
    assert.equal((await ask(before)).status, 401);
    await db.knex('users').where({ id: user.id }).update({
        utc_sessions_revoked_on: new Date(Date.now() - 5000)
    });
    assert.equal((await ask(await makeToken(user.id))).status, 200);
});

test('tokens: made, listed and revoked by their owner only', async () => {
    const ana = await createUser();
    const bia = await createUser();
    const as = async (email: string): Promise<[string, string]> =>
        ['Authorization', `Bearer ${await login(email)}`];
    const asAna = await as(ana.email);
    const asBia = await as(bia.email);
    const url = '/api/user/mcp-tokens';

    assert.equal((await request(api).get(url)).status, 401);
    for (const wrong of [
        { name: 'x', days: 31 }, { name: '', days: 30 }, { name: 'x' }
    ]) {
        const res = await request(api).post(url).set(...asAna).send(wrong);
        assert.equal(res.status, 400);
    }

    const made = await request(api).post(url).set(...asAna)
        .send({ name: 'Claude', days: 30 });
    assert.equal(made.status, 200);
    assert.equal(made.headers['cache-control'], 'no-store');
    assert.equal(made.body.mcpToken.can_write, false);
    assert.equal((await ask(made.body.token)).status, 200);

    const listed = await request(api).get(url).set(...asAna);
    assert.equal(listed.body.tokens.length, 1);
    assert.ok(listed.body.tokens[0].utc_last_used_on);
    const saved = JSON.stringify([
        listed.body,
        await db.knex('mcp_tokens').where({ user_id: ana.id })
    ]);
    assert.ok(!saved.includes(made.body.token));
    assert.ok(!JSON.stringify(listed.body).includes('hash'));

    const { id } = made.body.mcpToken;
    assert.deepEqual(
        (await request(api).get(url).set(...asBia)).body.tokens, []
    );
    const notTheirs = await request(api).delete(`${url}/${id}`)
        .set(...asBia);
    assert.equal(notTheirs.status, 404);
    const revoked = await request(api).delete(`${url}/${id}`).set(...asAna);
    assert.equal(revoked.status, 200);
    assert.equal((await ask(made.body.token)).status, 401);
});

test('mcp: many wrong tokens are a 429', async () => {
    const own = createApp({ createContext: locale => new Context(locale) });
    let last = 0;
    for (let i = 0; i < 40 && last !== 429; i++) {
        last = (await ask('wrong', own)).status;
    }
    assert.equal(last, 429);

    const token = await makeToken((await createUser()).id);
    const good = await Promise.all(
        Array.from({ length: 40 }, () => ask(token, own))
    );
    assert.ok(good.every(res => res.status === 200));
});

test('mcp: what a caller sends never makes a line of the log', () => {
    assert.equal(oneLine('version: 1\nFAKE\u2028x'), 'version: 1 FAKE x');
    assert.equal(
        callName({ method: 'tools/call', params: { name: 'a\nb' } }),
        'tools/call ab'
    );
    assert.equal(callName({ method: 7 }), 'unknown');
});

test('mcp: one message at a time, never a batch', async () => {
    const token = await makeToken((await createUser()).id);
    for (const body of [[PING, PING], [PING], []]) {
        const res = await request(app).post('/mcp')
            .set('Accept', 'application/json, text/event-stream')
            .set('Authorization', `Bearer ${token}`)
            .send(body);
        assert.equal(res.status, 400);
        assert.equal(res.body.code, 'bodyInvalid');
    }
});
