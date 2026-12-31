import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#api/create-app.js';
import Context from '#core/context.js';
import '#tests/helpers.js';

const app = createApp();
const { oauth } = new Context();

test('apple: a nonce is ours, and works once', async () => {
    const { body } = await request(app).post('/api/auth/apple/nonce');
    assert.match(body.nonce, /^[0-9a-f]{64}$/);

    assert.equal(await oauth.useCode(body.nonce, 'google-app'), null);
    const other = await request(app).post('/api/auth/apple/nonce');
    assert.ok(await oauth.useCode(other.body.nonce, 'apple-nonce'));
    assert.equal(await oauth.useCode(other.body.nonce, 'apple-nonce'), null);
    assert.equal(await oauth.useCode('made-up', 'apple-nonce'), null);
});
