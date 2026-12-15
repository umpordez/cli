import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { makeApi } from '../server/app.js';
import { openDatabase } from '../server/db.js';

// Runs on its own database, created on the first run.
const DATABASE = process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/{{DB_NAME}}_test';

let db: Knex;
let server: http.Server;

before(async () => {
    db = await openDatabase(DATABASE);
    await db('items').delete();
    server = http.createServer(makeApi(db));
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
});

after(async () => {
    server?.close();
    await db?.destroy();
});

async function call(method: string, path = '', body?: object) {
    const { port } = server.address() as AddressInfo;
    const response = await fetch(
        `http://localhost:${port}/api/items${path}`, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: body && JSON.stringify(body)
        }
    );
    return { status: response.status, data: await response.json() };
}

const ITEM = {
    name: 'First', status: 'todo', notes: '50% done', due_on: '2026-12-31'
};

test('creates, finds, changes and deletes', async () => {
    const { status, data: { item } } = await call('POST', '', ITEM);
    assert.equal(status, 201);
    assert.equal(item.due_on, ITEM.due_on);

    const found = await call('GET', '?search=50%25');
    assert.deepEqual(found.data.rows, [item]);
    assert.deepEqual(found.data.counts, { todo: 1, doing: 0, done: 0 });

    await call('PATCH', `/${item.id}`, { status: 'done' });
    assert.equal((await call('GET', '?status=todo')).data.total, 0);
    const [done] = (await call('GET', '?status=done')).data.rows;
    assert.equal(done.name, ITEM.name);

    assert.equal((await call('DELETE', `/${item.id}`)).status, 200);
    assert.equal((await call('DELETE', `/${item.id}`)).status, 404);
});

test('rejects invalid data', async () => {
    for (const change of [
        { name: ' ' }, { status: 'nope' }, { due_on: '31/12/2026' }
    ]) {
        const { status, data } = await call('POST', '', {
            ...ITEM, ...change
        });
        assert.equal(status, 400);
        assert.equal(data.code, 'invalid');
    }
});

test('only answers to localhost', async () => {
    const { port } = server.address() as AddressInfo;
    const status = await new Promise(done => http.get({
        port, host: '127.0.0.1', path: '/api/items',
        headers: { host: 'evil.example' }
    }, res => done(res.resume().statusCode)));
    assert.equal(status, 403);
});
