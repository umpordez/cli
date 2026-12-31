import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import Context from '#core/context.js';
import {
    createUser,
    deleteAfterTests,
    testEmail
} from '#tests/helpers.js';
import { IdentityProvider } from '#tests/identity-provider.js';

const app = createApp();
const { auth, oauth } = new Context();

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
    assert.deepEqual(oauth.readState(state).challenge, challenge);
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
        oauth.signState({ challenge: pkce().challenge })
    ));
});

test('google: the code is traded once, by who has the verifier', async () => {
    const user = await createUser();
    const { verifier, challenge } = pkce();
    const issue = () => oauth.issueCode(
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

    const late = await oauth.issueCode(
        'google-app', -1000, { userId: user.id, challenge }
    );
    assert.equal((await exchange(late, verifier)).status, 403);
});

async function callback(challenge: string): Promise<URL> {
    const res = await request(app).get('/api/auth/google/callback').query({
        code: 'from-google', state: oauth.signState({ challenge })
    });
    assert.equal(res.status, 302);
    return new URL(res.headers.location ?? '');
}

test('google: from the callback to a session in the app', async t => {
    const provider = new IdentityProvider(
        t, 'https://www.googleapis.com/oauth2/v3/certs', {
            iss: 'https://accounts.google.com',
            aud: 'test-client.apps.googleusercontent.com'
        }
    );
    const { verifier, challenge } = pkce();
    const email = testEmail();
    const failed = await callback(challenge);
    assert.ok(failed.searchParams.get('error'));
    assert.equal(failed.searchParams.get('code'), null);

    provider.answer('https://oauth2.googleapis.com/token', {
        id_token: provider.sign({
            sub: crypto.randomUUID(), email, email_verified: true, name: 'Ana'
        })
    });
    const code = (await callback(challenge)).searchParams.get('code');
    const session = await request(app).post('/api/auth/google/exchange')
        .send({ code, verifier });
    assert.equal(session.status, 200);
    deleteAfterTests(session.body.user.id);
    assert.equal(session.body.user.email, email);
    assert.equal(session.body.user.name, 'Ana');
    assert.ok(session.body.token);
});
