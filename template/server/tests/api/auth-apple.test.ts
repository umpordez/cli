import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import Context from '#core/context.js';
import { deleteAfterTests, testEmail } from '#tests/helpers.js';
import { IdentityProvider } from '#tests/identity-provider.js';

const app = createApp();
const { oauth } = new Context();
const BUNDLE = 'local.test.app';

process.env.APPLE_BUNDLE_ID = BUNDLE;

function apple(t: TestContext): IdentityProvider {
    return new IdentityProvider(t, 'https://appleid.apple.com/auth/keys', {
        iss: 'https://appleid.apple.com',
        aud: BUNDLE
    });
}

async function newNonce(): Promise<string> {
    return (await request(app).post('/api/auth/apple/nonce')).body.nonce;
}

function signIn(id_token: string) {
    return request(app).post('/api/auth/apple/mobile')
        .send({ id_token, firstName: 'Ana', lastName: 'Lima' });
}

test('apple: a nonce is ours, and works once', async () => {
    const { body } = await request(app).post('/api/auth/apple/nonce');
    assert.match(body.nonce, /^[0-9a-f]{64}$/);

    assert.equal(await oauth.useCode(body.nonce, 'google-app'), null);
    const other = await request(app).post('/api/auth/apple/nonce');
    assert.ok(await oauth.useCode(other.body.nonce, 'apple-nonce'));
    assert.equal(await oauth.useCode(other.body.nonce, 'apple-nonce'), null);
    assert.equal(await oauth.useCode('made-up', 'apple-nonce'), null);
});

test('apple: the first time makes the person, the next finds them', async t => {
    const provider = apple(t);
    const sub = crypto.randomUUID();
    const email = testEmail();
    const token = async () => provider.sign({
        sub, email, email_verified: 'true', nonce: await newNonce()
    });

    const first = await signIn(await token());
    assert.equal(first.status, 200);
    deleteAfterTests(first.body.user.id);
    assert.equal(first.body.user.email, email);
    assert.equal(first.body.user.name, 'Ana Lima');
    assert.ok(first.body.refreshToken);

    const again = await signIn(await token());
    assert.equal(again.body.user.id, first.body.user.id);
});

test('apple: a token that is not for us, or used before, is refused',
    async t => {
        const provider = apple(t);
        const person = {
            sub: crypto.randomUUID(), email: testEmail(), email_verified: true
        };
        const used = await newNonce();
        await oauth.useCode(used, 'apple-nonce');
        const refused = {
            'another app': { nonce: await newNonce(), aud: 'other.app' },
            'another issuer': { nonce: await newNonce(), iss: 'https://a.co' },
            'too old': { nonce: await newNonce(), exp: 1 },
            'nonce used': { nonce: used },
            'no nonce': {}
        };
        for (const [why, claims] of Object.entries(refused)) {
            const res = await signIn(provider.sign({ ...person, ...claims }));
            assert.equal(res.status, 403, why);
            assert.equal(res.body.code, 'appleTokenInvalid', why);
        }

        const hidden = await signIn(provider.sign({
            ...person, email_verified: false, nonce: await newNonce()
        }));
        assert.equal(hidden.status, 400);
        assert.equal(hidden.body.code, 'appleEmailMissing');
    });
