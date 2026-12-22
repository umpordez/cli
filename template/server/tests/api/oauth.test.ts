import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import createApp from '#api/create-app.js';
import Context from '#core/context.js';
import { createUser } from '#tests/helpers.js';

const app = createApp();
const auth = new Context().auth;

process.env.GOOGLE_WEB_CLIENT_ID = 'test-client.apps.googleusercontent.com';
process.env.GOOGLE_WEB_CLIENT_SECRET = 'test-client-secret';

function pkce() {
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier)
        .digest('base64url');
    return { verifier, challenge };
}

test('google: the app sends a challenge, the state is signed', async () => {
    const { challenge } = pkce();

    const bare = await request(app).get('/api/auth/google/app');
    assert.equal(bare.status, 400);

    const res = await request(app).get('/api/auth/google/app')
        .query({ challenge });
    assert.equal(res.status, 302);

    const target = new URL(res.headers.location ?? '');
    assert.equal(target.host, 'accounts.google.com');
    const state = target.searchParams.get('state') ?? '';
    assert.deepEqual(auth.readState(state).challenge, challenge);
});

test('google: a state we did not sign ends the callback', async () => {
    const user = await createUser();
    const forged = Buffer.from(JSON.stringify({ kind: 'app' }))
        .toString('base64url');

    for (const state of [forged, auth.generateToken(user.id)]) {
        const res = await request(app).get('/api/auth/google/callback')
            .query({ code: 'from-google', state });
        assert.equal(res.status, 403);
        assert.equal(res.body.code, 'googleFailed');
        assert.equal(res.headers.location, undefined);
    }

    const none = await request(app).get('/api/auth/google/callback')
        .query({ code: 'from-google' });
    assert.equal(none.status, 400);

    assert.throws(() => auth.verifyToken(
        auth.signState({ challenge: pkce().challenge })
    ));
});

test('google: the code is traded once, by who has the verifier', async () => {
    const user = await createUser();
    const { verifier, challenge } = pkce();
    const issue = () => auth.issueCode(
        'google-app', 60000, { userId: user.id, challenge }
    );
    const exchange = (code: string, withVerifier: string) =>
        request(app).post('/api/auth/google/exchange')
            .send({ code, verifier: withVerifier });

    const stolen = await issue();
    assert.equal((await exchange(stolen, pkce().verifier)).status, 403);
    assert.equal((await exchange(stolen, verifier)).status, 403);

    const code = await issue();
    const res = await exchange(code, verifier);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, user.id);
    assert.ok(res.body.token);
    assert.ok(res.body.refreshToken);
    assert.equal((await exchange(code, verifier)).status, 403);

    const late = await auth.issueCode(
        'google-app', -1000, { userId: user.id, challenge }
    );
    assert.equal((await exchange(late, verifier)).status, 403);
});

test('apple: a nonce is ours, and works once', async () => {
    const { body } = await request(app).post('/api/auth/apple/nonce');
    assert.match(body.nonce, /^[0-9a-f]{64}$/);

    assert.equal(await auth.useCode(body.nonce, 'google-app'), null);
    const other = await request(app).post('/api/auth/apple/nonce');
    assert.ok(await auth.useCode(other.body.nonce, 'apple-nonce'));
    assert.equal(await auth.useCode(other.body.nonce, 'apple-nonce'), null);
    assert.equal(await auth.useCode('made-up', 'apple-nonce'), null);
});
