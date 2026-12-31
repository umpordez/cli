import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import { newPerson } from '#tests/helpers.js';

const app = createApp();

test('health: a login, and up to 1 MB of events', async () => {
    const events = (bytes: number) => ({
        events: [{
            kind: 'steps',
            occurredAt: new Date().toISOString(),
            payload: { note: 'x'.repeat(bytes) }
        }]
    });
    const anonymous = await request(app).post('/api/health/sync')
        .send(events(10));
    assert.equal(anonymous.status, 401);

    const { auth } = await newPerson();
    const sync = (bytes: number) =>
        request(app).post('/api/health/sync').set(...auth).send(events(bytes));
    assert.equal((await sync(300 * 1024)).status, 200);
    assert.equal((await sync(2 * 1024 * 1024)).status, 413);
});
