/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from './migrations';

// The same steps as db/index.ts, over an in-memory SQLite.
function migrated(): DatabaseSync {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON;');
    for (const sql of MIGRATIONS) {
        db.exec(sql);
    }
    return db;
}

describe('migrations', () => {
    it('all run, in order, on a fresh database', () => {
        assert.doesNotThrow(() => migrated());
    });

    it('2: a pref is saved once per key', () => {
        const db = migrated();
        const save = db.prepare(
            `INSERT INTO prefs (key, value) VALUES (?, ?)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value`
        );
        save.run('sort', '"newest"');
        save.run('sort', '"oldest"');
        const rows = db.prepare('SELECT value FROM prefs').all();
        assert.deepEqual(rows.map(r => r.value), ['"oldest"']);
    });
});
