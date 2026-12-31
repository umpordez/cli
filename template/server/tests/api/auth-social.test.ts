import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import Context from '#core/context.js';
import { db } from '#core/db.js';
import { createUser, PASSWORD } from '#tests/helpers.js';

const app = createApp();

function login(email: string) {
    return request(app).post('/api/login').send({ email, password: PASSWORD });
}

function me(token: string) {
    return request(app).get('/api/auth')
        .set('Authorization', `Bearer ${token}`);
}

async function verifiedOn(userId: string): Promise<Date | null> {
    const row = await db.knex('users').where({ id: userId }).first();
    return row.utc_email_verified_on;
}

test('oauth: an unproved email loses its password when linked', async () => {
    const context = new Context();
    const planted = await createUser();
    const session = (await login(planted.email)).body;
    await new Promise(resolve => setTimeout(resolve, 1100));

    const linked = await context.oauth.findOrCreateUser({
        provider: 'google',
        providerUserId: `google-${planted.id}`,
        email: planted.email
    });
    assert.equal(linked.id, planted.id);
    assert.equal((await login(planted.email)).status, 401);
    assert.ok(await verifiedOn(planted.id));

    assert.equal((await me(session.token)).status, 401);
    const refreshed = await request(app).post('/api/auth/refresh')
        .send({ refreshToken: session.refreshToken });
    assert.equal(refreshed.status, 401);
});

test('oauth: a proved email keeps its password when linked', async () => {
    const context = new Context();
    const user = await createUser();
    await db.knex('users').where({ id: user.id })
        .update({ utc_email_verified_on: new Date() });

    await context.oauth.findOrCreateUser({
        provider: 'apple',
        providerUserId: `apple-${user.id}`,
        email: user.email
    });
    assert.equal((await login(user.email)).status, 200);
});
