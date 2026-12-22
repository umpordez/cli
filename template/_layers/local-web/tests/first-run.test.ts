import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    fixesFor, isFixable, isRefused, type Found
} from '../server/console/database-setup.js';

// What the first run offers when there is no PostgreSQL to open. Only
// the choice is tested: nothing is installed and no database is needed.

const MAC: Found = {
    platform: 'darwin', user: 'sam', brew: true, formula: '', apt: false,
    server: false, docker: 'missing', container: false
};
const LINUX: Found = { ...MAC, platform: 'linux', brew: false, apt: true };

const commands = (found: Found, refused = false) =>
    fixesFor(found, refused, 'secret').map(fix =>
        fix.commands.map(one => one.join(' ')));

test('database: starts what is there before installing another', () => {
    assert.deepEqual(commands({ ...MAC, formula: 'postgresql@16' }), [
        ['brew services start postgresql@16']
    ]);
    assert.deepEqual(commands(MAC), [
        ['brew install postgresql@18', 'brew services start postgresql@18']
    ]);
    assert.deepEqual(commands({ ...LINUX, server: true })[0], [
        'sudo systemctl start postgresql',
        'sudo -u postgres createuser --createdb sam'
    ]);
    assert.deepEqual(commands({ ...MAC, brew: false }), []);
});

test('database: docker keeps the password out of the screen', () => {
    const [, docker] = fixesFor({ ...MAC, docker: 'running' }, false, 'secret');
    assert.ok(!docker.commands[0].join(' ').includes('secret'));
    assert.equal(docker.env?.POSTGRES_PASSWORD, 'secret');
    assert.match(docker.db!, /^postgres:\/\/postgres:secret@127\.0\.0\.1:/);
    // Made before: it is started, and comes first.
    const [[start]] = commands({ ...MAC, docker: 'running', container: true });
    assert.match(start, /^docker start \S+-db$/);
});

test('database: tells a refused login from a server that is off', () => {
    const off = Object.assign(new Error(''), { code: 'ECONNREFUSED' });
    const password = Object.assign(new Error('no'), { code: '28P01' });
    const none = new Error(
        'SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string'
    );
    assert.ok(isFixable(off) && !isRefused(off));
    assert.ok(isRefused(password) && isRefused(none));
    assert.ok(!isFixable(new Error('syntax error')));
    assert.deepEqual(commands(LINUX, true), [
        ['sudo -u postgres createuser --createdb sam']
    ]);
});
