import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#apps/api/create-app.js';
import { startStorage } from '#tests/fake-storage.js';
import { newPerson } from '#tests/helpers.js';

const storage = await startStorage();
const app = createApp();
const PNG = { filename: 'me.png', contentType: 'image/png' };

test('files: what a person sends comes back the same', async () => {
    const { accountId, auth } = await newPerson();
    const files = `/api/account/${accountId}/files`;
    const sent = await request(app).post(`${files}/upload`).set(...auth)
        .attach('file', Buffer.from('%PDF one'), {
            filename: 'relatório.pdf', contentType: 'application/pdf'
        });
    assert.equal(sent.status, 200);
    const { key, size, mimetype } = sent.body.file;
    assert.ok(key.startsWith(`uploads/${accountId}/`));
    assert.ok(key.endsWith('.pdf'));
    assert.deepEqual([size, mimetype], [8, 'application/pdf']);

    const back = await request(app).get(`${files}/download/${key}`)
        .set(...auth);
    assert.equal(back.status, 200);
    assert.equal(back.body.toString(), '%PDF one');
    assert.match(back.headers['content-disposition'] ?? '', /^attachment/);

    const signed = await request(app).get(`${files}/signed-url`)
        .query({ key }).set(...auth);
    const opened = await fetch(signed.body.signedUrl);
    assert.equal(await opened.text(), '%PDF one');
});

test('files: a wrong type, no file and an unknown key are told', async () => {
    const { accountId, auth } = await newPerson();
    const files = `/api/account/${accountId}/files`;
    const before = storage.keys();

    const page = await request(app).post(`${files}/upload`).set(...auth)
        .attach('file', Buffer.from('<script>'), {
            filename: 'a.html', contentType: 'text/html'
        });
    assert.equal(page.status, 400);
    assert.equal(page.body.code, 'fileTypeNotAllowed');

    const empty = await request(app).post(`${files}/upload`).set(...auth);
    assert.equal(empty.status, 400);
    assert.equal(empty.body.code, 'fileMissing');
    assert.deepEqual(storage.keys(), before);

    const lost = await request(app)
        .get(`${files}/download/uploads/${accountId}/lost.pdf`).set(...auth);
    assert.equal(lost.status, 404);
    assert.equal(lost.body.code, 'fileNotFound');
});

test('avatar: a new one takes the place of the old one', async () => {
    const { id, auth } = await newPerson();
    const mine = () => storage.keys()
        .filter(key => key.startsWith(`avatars/${id}/`));
    const send = (image: string) => request(app).post('/api/user/avatar')
        .set(...auth).attach('avatar', Buffer.from(image), PNG);

    assert.equal((await send('first')).status, 200);
    const [first] = mine();
    assert.equal((await send('second')).status, 200);
    assert.equal(mine().length, 1);
    assert.notEqual(mine()[0], first);

    const me = await request(app).get('/api/auth').set(...auth);
    const shown = await fetch(me.body.user.avatar_url);
    assert.equal(await shown.text(), 'second');

    const gone = await request(app).delete('/api/user/avatar').set(...auth);
    assert.equal(gone.status, 200);
    assert.deepEqual(mine(), []);
    const after = await request(app).get('/api/auth').set(...auth);
    assert.equal(after.body.user.avatar_url, null);
});
