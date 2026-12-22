import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import createApp from '#api/create-app.js';
import { AppError } from '#core/errors.js';
import { downloadName, getBucketName, getS3Client } from '#core/s3.js';
import { createUser, deleteAfterTests, PASSWORD, testEmail }
    from '#tests/helpers.js';

const app = createApp();

async function signedUp() {
    const { body } = await request(app).post('/api/signup')
        .send({ email: testEmail(), password: PASSWORD, name: 'Ana' });
    deleteAfterTests(body.user.id);
    return {
        accountId: body.account.id as string,
        auth: ['Authorization', `Bearer ${body.token}`] as [string, string]
    };
}

test('content/sign: needs a login and a path under content/', async () => {
    const anonymous = await request(app).post('/api/content/sign')
        .send({ path: 'content/intro.mp3' });
    assert.equal(anonymous.status, 401);

    const { auth } = await signedUp();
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

test('files: a key of another account is refused', async () => {
    const mine = await signedUp();
    const theirs = await signedUp();
    const key = `uploads/${theirs.accountId}/1-abc.pdf`;

    const signed = await request(app)
        .get(`/api/account/${mine.accountId}/files/signed-url`)
        .query({ key }).set(...mine.auth);
    assert.equal(signed.status, 403);

    const download = await request(app)
        .get(`/api/account/${mine.accountId}/files/download/${key}`)
        .set(...mine.auth);
    assert.equal(download.status, 403);

    const climbing = await request(app)
        .get(`/api/account/${mine.accountId}/files/signed-url`)
        .query({ key: `uploads/${mine.accountId}/../${theirs.accountId}/x` })
        .set(...mine.auth);
    assert.equal(climbing.status, 403);

    const outsider = await request(app)
        .get(`/api/account/${theirs.accountId}/files/signed-url`)
        .query({ key }).set(...mine.auth);
    assert.equal(outsider.status, 403);
});

test('files: without storage they answer 503, the app runs', t => {
    const saved = { ...process.env };
    t.after(() => {
        process.env = saved;
    });
    process.env.AWS_SECRET_ACCESS_KEY = 'your-secret-key';
    process.env.S3_BUCKET = '';

    for (const read of [getS3Client, getBucketName]) {
        assert.throws(read, (err: unknown) =>
            err instanceof AppError
            && err.statusCode === 503
            && err.message === 'filesNotConfigured');
    }
});

test('files: an upload without storage is a 503, not a crash', async () => {
    const user = await createUser();
    const login = await request(app).post('/api/login')
        .send({ email: user.email, password: PASSWORD });

    const res = await request(app).post('/api/user/avatar')
        .set('Authorization', `Bearer ${login.body.token}`)
        .attach('avatar', Buffer.from('not a real png'), 'me.png');
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'filesNotConfigured');
});

test('files: a download name has nothing to break a header', () => {
    assert.equal(downloadName('uploads/a/1-ab.pdf'), '1-ab.pdf');
    assert.equal(downloadName('uploads/a/x"\r\ny: z.pdf'), 'x___y__z.pdf');
    assert.equal(downloadName('uploads/a/'), 'file');
});
