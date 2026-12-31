import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REDACTED, redact, redactPath, redactUrl } from '#core/redact.js';

test('redactUrl hides one-time tokens in the path', () => {
    assert.equal(
        redactUrl('/api/reset-password/abc123'),
        `/api/reset-password/${REDACTED}`
    );
    assert.equal(
        redactUrl('http://localhost/recover/abc123?x=1'),
        `http://localhost/recover/${REDACTED}?x=1`
    );
});

test('redactUrl hides secret query parameters, keeps the others', () => {
    assert.equal(
        redactUrl('/api/auth/google/callback?code=4/abc&state=xyz'),
        `/api/auth/google/callback?code=${REDACTED}&state=xyz`
    );
    assert.equal(
        redactUrl('/x?refreshToken=abc&page=2&password=p'),
        `/x?refreshToken=${REDACTED}&page=2&password=${REDACTED}`
    );
    assert.equal(redactUrl('/api/users?page=2'), '/api/users?page=2');
});

test('redactPath hides what looks like a key, keeps names and ids', () => {
    assert.equal(
        redactPath('/services/T024/B067/x8Kq2LmP0aZ4rT6vW1yB3nCd'),
        `/services/T024/B067/${REDACTED}`
    );
    assert.equal(
        redactPath('/bot123456:AAH-x8Kq2LmP0aZ4rT6vW1yB3nCd/sendMessage'),
        `/${REDACTED}/sendMessage`
    );
    const kept = '/accounts/3f2504e0-4f89-41d3-9a0c-0305e82c3301'
        + '/oauth-authorization-server';
    assert.equal(redactPath(kept), kept);
});

test('redact hides sensitive keys at any depth, copies the rest', () => {
    const data = {
        email: 'a@b.c',
        password: 'p',
        nested: { refreshToken: 't', list: [{ secret: 's', ok: 1 }] },
        headers: { authorization: 'Bearer x', cookie: 'a=b' }
    };
    assert.deepEqual(redact(data), {
        email: 'a@b.c',
        password: REDACTED,
        nested: {
            refreshToken: REDACTED,
            list: [{ secret: REDACTED, ok: 1 }]
        },
        headers: { authorization: REDACTED, cookie: REDACTED }
    });
    assert.equal(data.password, 'p');
});

test('redact leaves what is not a plain object alone', () => {
    const date = new Date();
    assert.equal(redact('text'), 'text');
    assert.equal(redact(null), null);
    assert.equal(redact(date), date);
});
