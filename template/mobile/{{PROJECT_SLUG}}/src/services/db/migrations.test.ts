/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS, SHARED_TABLES, USER_TABLES } from './migrations';

// The same steps as db/index.ts, over an in-memory SQLite.
function migrated(): DatabaseSync {
    const db = new DatabaseSync(':memory:');
    for (const migration of MIGRATIONS) {
        db.exec(migration.up);
    }
    return db;
}

describe('migrations', () => {
    it('all run, in order, on a fresh database', () => {
        assert.doesNotThrow(() => migrated());
    });

    it('have versions 1, 2, 3… with no gap', () => {
        assert.deepEqual(
            MIGRATIONS.map(m => m.version),
            MIGRATIONS.map((_, i) => i + 1)
        );
    });

    // A table in neither list is never erased on logout nor backed up.
    it('every table is listed as the user\'s or shared', () => {
        const rows = migrated().prepare(
            `SELECT name FROM sqlite_master
             WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
        ).all() as Array<{ name: string }>;
        const listed: string[] = [...USER_TABLES, ...SHARED_TABLES];
        const missing = rows.map(r => r.name)
            .filter(name => !listed.includes(name));
        assert.deepEqual(missing, []);
    });
});
