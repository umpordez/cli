import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import { startStorage } from '#tests/fake-storage.js';
import { newPerson, type Person } from '#tests/helpers.js';

const storage = await startStorage();
const app = createApp();
const TOO_BIG = 20 * 1024 * 1024 + 1;

function read({ auth }: Person, route: string) {
    return request(app).get(`/api/backup/${route}`).set(...auth);
}

function write({ auth }: Person, route: string) {
    return request(app).post(`/api/backup/${route}`).set(...auth);
}

async function upload(person: Person, data: string | Buffer): Promise<void> {
    const { body } = await write(person, 'upload-url');
    const sent = await fetch(body.url, {
        method: 'PUT',
        body: data,
        headers: { 'Content-Type': 'application/json' }
    });
    assert.equal(sent.status, 200);
}

test('backup: sent, made the current one, and read back', async () => {
    const person = await newPerson();
    assert.deepEqual((await read(person, 'info')).body, {
        ok: true, exists: false
    });
    assert.equal((await read(person, 'download-url')).body.ok, false);

    await upload(person, '{"items":[1]}');
    assert.equal((await read(person, 'info')).body.exists, false);
    assert.equal((await write(person, 'promote')).status, 200);

    assert.deepEqual((await read(person, 'info')).body, {
        ok: true,
        exists: true,
        size: 13,
        lastModified: '2026-01-01T00:00:00.000Z'
    });
    const { body } = await read(person, 'download-url');
    assert.equal(body.size, 13);
    assert.equal(await (await fetch(body.url)).text(), '{"items":[1]}');
});

test('backup: one that is too big never replaces the good one', async () => {
    const person = await newPerson();
    await upload(person, 'good');
    await write(person, 'promote');

    await upload(person, Buffer.alloc(TOO_BIG));
    const refused = await write(person, 'promote');
    assert.equal(refused.status, 413);
    assert.equal(refused.body.code, 'backupTooLarge');
    assert.equal((await read(person, 'info')).body.size, 4);
    assert.deepEqual(
        storage.keys().filter(key => key.includes(person.id)),
        [`user/${person.id}/data.json`]
    );
});

test('backup: nothing sent is a 404, and each person has one', async () => {
    const [ana, bia] = [await newPerson(), await newPerson()];
    const none = await write(ana, 'promote');
    assert.equal(none.status, 404);
    assert.equal(none.body.code, 'fileNotFound');

    await upload(ana, 'of ana');
    await write(ana, 'promote');
    assert.equal((await read(bia, 'info')).body.exists, false);

    for (const route of ['info', 'download-url']) {
        const res = await request(app).get(`/api/backup/${route}`);
        assert.equal(res.status, 401, route);
    }
});
