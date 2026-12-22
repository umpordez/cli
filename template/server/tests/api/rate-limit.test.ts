import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#api/create-app.js';
import createSiteApp from '#root/apps/site-api/create-app.js';
import { LOCALES, translator } from '#root/i18n/index.js';
import { createUser, PASSWORD, testEmail } from '#tests/helpers.js';

// In a file of its own: each test file is a process, with its own
// counters, so these requests don't use up the limits of other tests.

const app = createApp();

function login(email: string, password: string) {
    return request(app).post('/api/login')
        .set('Accept-Language', LOCALES[0])
        .send({ email, password });
}

test('login: the 6th wrong password for an email is refused', async () => {
    const email = testEmail();

    for (let attempt = 1; attempt <= 5; attempt++) {
        assert.equal((await login(email, 'wrong-password')).status, 401);
    }

    // Upper case and spaces are the same email.
    const res = await login(` ${email.toUpperCase()} `, 'wrong-password');
    assert.equal(res.status, 429);
    assert.deepEqual(res.body, {
        ok: false,
        code: 'tooManyRequests',
        message: translator(LOCALES[0])('errors.tooManyRequests')
    });
    assert.ok(Number(res.headers['retry-after']) > 0);

    // Another email from the same IP still gets in the door.
    assert.equal((await login(testEmail(), 'wrong-password')).status, 401);
});

test('login: the ones that work are not counted', async () => {
    const user = await createUser();

    for (let attempt = 1; attempt <= 8; attempt++) {
        assert.equal((await login(user.email, PASSWORD)).status, 200);
    }
});

test('public API: writes are limited by IP, reads are not', async () => {
    const site = createSiteApp();

    for (let attempt = 1; attempt <= 60; attempt++) {
        const res = await request(site).post('/site/nothing-here');
        assert.equal(res.status, 404);
    }
    assert.equal(
        (await request(site).post('/site/nothing-here')).status, 429
    );
    assert.equal((await request(site).get('/site/health')).status, 200);
});
