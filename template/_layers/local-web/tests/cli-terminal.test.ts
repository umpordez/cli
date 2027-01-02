import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
    checkLines, MIN_NODE, nodeCheck, whereIs
} from '#console/checks.js';
import { statusLines, type Status } from '#console/status.js';
import { closest } from '#console/closest.js';
import { ago } from '#console/format.js';
import { hasColor } from '#console/style.js';
import { isNewer } from '#console/update.js';
import dirname from '#core/dirname.js';

const STATUS: Status = {
    items: { todo: 0, doing: 0, done: 0 }, changed: null, up: false
};

test('a typo gets the command that was meant', () => {
    const known = ['setup', 'status', 'doctor', 'help'];
    assert.equal(closest('stauts', known), 'status');
    assert.equal(closest('docter', known), 'doctor');
    assert.equal(closest('banana', known), undefined);
});

test('versions are compared by number', () => {
    assert.ok(isNewer('0.10.0', '0.9.2'));
    assert.ok(isNewer('1.0.0', '0.9.9'));
    assert.ok(!isNewer('0.4.0', '0.4.0'));
    assert.ok(!isNewer('0.5.0-beta.1', '0.4.0'));
});

test('color only where someone sees it', () => {
    assert.ok(hasColor({ isTTY: true }, {}));
    assert.ok(!hasColor({ isTTY: false }, {}));
    assert.ok(!hasColor({ isTTY: true }, { NO_COLOR: '1' }));
    assert.ok(hasColor({ isTTY: false }, { FORCE_COLOR: '1' }));
});

test('times as a person says them', () => {
    const now = Date.parse('2026-12-20T12:00:00Z');
    assert.equal(ago('2026-12-20T11:59:40Z', now), 'just now');
    assert.equal(ago('2026-12-20T11:00:00Z', now), '1 hour ago');
    assert.equal(ago('2026-12-17T12:00:00Z', now), '3 days ago');
});

test('doctor: an old Node fails, with what to do', () => {
    assert.equal(nodeCheck(`${MIN_NODE.join('.')}.0`).state, 'ok');
    assert.equal(nodeCheck(`${MIN_NODE[0] + 4}.0.0`).state, 'ok');
    const old = nodeCheck(`${MIN_NODE[0]}.${MIN_NODE[1] - 1}.0`);
    assert.equal(old.state, 'fail');
    assert.ok(checkLines([old]).join('\n')
        .includes(`${MIN_NODE.join('.')} or newer`));
});

test('doctor: a password never shows', () => {
    const where = whereIs('postgres://sam:secret@db.example:5433/things');
    assert.equal(where, '"things" on db.example:5433');
    assert.ok(!whereIs('postgres://sam:secret@').includes('secret'));
});

test('status says only what there is', () => {
    const empty = statusLines(STATUS).join('\n');
    assert.match(empty, /none yet/);
    assert.doesNotMatch(empty, /Changed/);
    const busy = statusLines({
        items: { todo: 1, doing: 0, done: 8 }, changed: new Date(), up: true
    }).join('\n');
    assert.match(busy, /9 items: 1 to do, 8 done/);
    assert.match(busy, /just now/);
});

test('the oldest Node is the same everywhere it is written', () => {
    const read = (file: string) =>
        fs.readFileSync(path.join(dirname, file), 'utf8');
    const { bin, engines } = JSON.parse(read('package.json'));
    assert.equal(engines.node, `>=${MIN_NODE.join('.')}.0`);
    for (const file of Object.values<string>(bin)) {
        assert.ok(read(file).includes(
            `var MIN_NODE = [${MIN_NODE.join(', ')}];`
        ));
    }
});

test('a typo leaves with 2, before any database', () => {
    assert.throws(() => execFileSync(
        process.execPath, ['--import', 'tsx', 'cli.ts', 'stauts'],
        { cwd: dirname, stdio: 'pipe' }
    ), (err: { status: number; stderr: Buffer }) =>
        err.status === 2 && / status"\?/.test(`${err.stderr}`));
});
