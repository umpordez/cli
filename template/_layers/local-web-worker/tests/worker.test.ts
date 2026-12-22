import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { Knex } from 'knex';
import { openDatabase } from '../server/db.js';
import { listen } from '../server/http.js';
import { WorkerRunModel } from '../server/models/worker-runs.js';
import { makeWorker } from '../server/worker/app.js';
import { currentBuild } from '../server/worker/build.js';
import { NAME, Worker, type Health } from '../server/worker/client.js';
import { verdict } from '../server/worker/keeper.js';
import { takePlace } from '../server/worker/lock.js';
import { Runner } from '../server/worker/runner.js';

// A database of its own: the tests of items run at the same time, and
// count what is in theirs.
const DATABASE = `${process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/{{DB_NAME}}_test'}_worker`;

let db: Knex;
const servers: http.Server[] = [];

before(async () => {
    db = await openDatabase(DATABASE);
    await db('worker_runs').delete();
    await db('items').delete();
});

after(async () => {
    for (const server of servers) {
        server.close();
    }
    await db?.destroy();
});

/** On any free port, closed with the others at the end. */
async function serve(app: http.RequestListener): Promise<number> {
    const server = http.createServer(app);
    servers.push(server);
    return listen(server, 0);
}

const unexpected = (err: Error): never => {
    throw err;
};

test('one worker per database, until it leaves', async () => {
    const first = await takePlace(DATABASE, unexpected);
    assert.ok(first);
    assert.equal(await takePlace(DATABASE, unexpected), null);

    await first.end();
    const next = await takePlace(DATABASE, unexpected);
    assert.ok(next);
    await next.end();
});

test('the task counts what is overdue, and the run is saved', async () => {
    const item = { name: 'Late', status: 'todo', due_on: '2020-01-31' };
    await db('items').insert([
        item,
        { ...item, name: 'Late, and done', status: 'done' },
        { ...item, name: 'Later', due_on: '2999-12-31' },
        { ...item, name: 'Whenever', due_on: null }
    ]);

    const run = await new Runner(db).run();
    assert.deepEqual(run.result, { overdue: 1 });
    assert.equal(run.error, '');
    assert.deepEqual(await new WorkerRunModel(db).last(), run);
});

test('a task that fails is a run with its error', async t => {
    t.mock.method(console, 'error', () => {});
    const runner = new Runner(db, async () => {
        throw new Error('the site was down');
    });
    const [run, same] = await Promise.all([runner.run(), runner.run()]);
    assert.equal(run.result, null);
    assert.equal(run.error, 'the site was down');
    // Asked twice at once, it ran once.
    assert.equal(same.id, run.id);
    assert.ok(!runner.running);
});

test('the keeper starts, keeps and replaces', () => {
    const ours: Health = {
        app: NAME, build: 'new', database: 'here', attached: true
    };
    assert.equal(verdict(null, 'new', false), 'start');
    assert.equal(verdict(ours, 'new', false), 'keep');
    assert.equal(verdict({ ...ours, build: 'old' }, 'new', false), 'replace');
    // Started by hand or by systemd: it stays, whatever its code.
    assert.equal(
        verdict({ ...ours, build: 'old', attached: false }, 'new', false),
        'keep'
    );
    // A newer site replaced ours: this one does not take it back.
    assert.equal(verdict({ ...ours, build: 'newer' }, 'new', true), 'keep');
    assert.equal(verdict(null, 'new', true), 'start');
});

test('the site finds its worker, and asks for a run', async () => {
    const runner = new Runner(db);
    const worker = new Worker(await serve(makeWorker(db, { runner })), db);

    const health = await worker.look();
    assert.equal(health?.build, currentBuild());
    assert.equal(health?.attached, false);
    // Not started by the site: not its to stop.
    await assert.rejects(worker.quit());

    await db('worker_runs').delete();
    await worker.run();
    let state = await worker.state();
    while (state.running || !state.run) {
        state = await worker.state();
    }
    assert.ok(state.up);
    assert.equal(state.run.result?.overdue, 1);
});

test('off is an answer, and another program is a problem', async () => {
    const free = await serve(() => {});
    servers.pop()!.close();
    const off = await new Worker(free, db).state();
    assert.deepEqual(
        [off.up, off.problem, off.running], [false, '', false]
    );
    assert.ok(off.run);

    const other = await serve((_req, res) => res.end('{"ok":true}'));
    const taken = await new Worker(other, db).state();
    assert.ok(!taken.up);
    assert.match(taken.problem, /taken by another program/);
    await assert.rejects(new Worker(other, db).look());
});
