import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import { db } from '#core/db.js';
import { PASSWORD, newPerson, type Person } from '#tests/helpers.js';

const app = createApp();
const PURCHASES = {
    apple: {
        platform: 'ios',
        transactionId: 'transaction-2',
        originalTransactionId: 'transaction-1'
    },
    google: {
        platform: 'android',
        purchaseToken: 'token-1',
        productId: 'premium_monthly'
    }
};

function send({ auth }: Person, route: string, body: object) {
    return request(app).post(`/api/iap/${route}`).set(...auth).send(body);
}

async function status({ auth }: Person) {
    const { body } = await request(app).get('/api/iap/status').set(...auth);
    return body;
}

test('purchase: each store unlocks, and every answer says so', async () => {
    for (const [provider, purchase] of Object.entries(PURCHASES)) {
        const person = await newPerson();
        assert.equal((await status(person)).is_premium, false);

        const bought = await send(person, 'validate', purchase);
        assert.equal(bought.status, 200);
        assert.equal(bought.body.is_premium, true);
        assert.equal((await status(person)).is_premium, true);

        const row = await db.knex('users').where({ id: person.id }).first();
        assert.equal(row.premium_provider, provider);

        const login = await request(app).post('/api/login')
            .send({ email: person.email, password: PASSWORD });
        assert.equal(login.body.user.is_premium, true);
        const refreshed = await request(app).post('/api/auth/refresh')
            .send({ refreshToken: login.body.refreshToken });
        assert.equal(refreshed.body.user.is_premium, true);
        const me = await request(app).get('/api/auth').set(...person.auth);
        assert.equal(me.body.user.is_premium, true);
    }
});

test('purchase: it ends on its date', async () => {
    const person = await newPerson();
    await send(person, 'validate', PURCHASES.apple);
    await db.knex('users').where({ id: person.id })
        .update({ premium_until: new Date(Date.now() - 1000) });

    const me = await request(app).get('/api/auth').set(...person.auth);
    assert.equal(me.body.user.is_premium, false);
    assert.deepEqual(await status(person), {
        ok: true, is_premium: false, premium_until: null
    });
});

test('purchase: a body that is of no store is a 400', async () => {
    const person = await newPerson();
    for (const body of [
        {}, { platform: 'web' }, { platform: 'ios', transactionId: 'one' }
    ]) {
        assert.equal((await send(person, 'validate', body)).status, 400);
    }
    const nobody = await request(app).post('/api/iap/validate')
        .send(PURCHASES.apple);
    assert.equal(nobody.status, 401);
});

test('simulate: turns it on and off, never in production', async t => {
    const person = await newPerson();
    await send(person, 'simulate', { active: true });
    assert.equal((await status(person)).is_premium, true);
    await send(person, 'simulate', { active: false });
    assert.equal((await status(person)).is_premium, false);

    const { NODE_ENV } = process.env;
    t.after(() => {
        process.env.NODE_ENV = NODE_ENV;
    });
    process.env.NODE_ENV = 'production';
    const simulated = await send(person, 'simulate', { active: true });
    assert.equal(simulated.status, 403);
    assert.equal(simulated.body.code, 'simulationDisabled');
    const unwritten = await send(person, 'validate', PURCHASES.apple);
    assert.equal(unwritten.status, 403);
    assert.equal(unwritten.body.code, 'purchaseNotVerified');
    assert.equal((await status(person)).is_premium, false);
});
