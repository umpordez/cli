import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import { newPerson } from '#tests/helpers.js';

const app = createApp();

test('content/sign: needs a login and a path under content/', async () => {
    const anonymous = await request(app).post('/api/content/sign')
        .send({ path: 'content/intro.mp3' });
    assert.equal(anonymous.status, 401);

    const { auth } = await newPerson();
    for (const path of [
        'user/someone/data.json',
        'uploads/contract.pdf',
        'content/../user/someone/data.json',
        'content/a b.mp3',
        '/content/intro.mp3',
        'content/',
        ['content/intro.mp3']
    ]) {
        const res = await request(app).post('/api/content/sign')
            .set(...auth).send({ path });
        assert.equal(res.status, 400, JSON.stringify(path));
        assert.equal(res.body.errors[0].field, 'path');
    }
});
