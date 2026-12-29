/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { MIGRATIONS } from '../db/migrations';
import { restoreOnce } from './restore-once';
import { mergeTables, readTables, type TablesDb } from './tables';

function device() {
    const sqlite = new DatabaseSync(':memory:');
    for (const migration of MIGRATIONS) {
        sqlite.exec(migration.up);
    }
    const db: TablesDb = {
        getAllAsync: async <T>(sql: string) =>
            sqlite.prepare(sql).all() as T[],
        runAsync: async (sql, params) =>
            sqlite.prepare(sql).run(...params as SQLInputValue[])
    };
    return { sqlite, db };
}

function titles(sqlite: DatabaseSync): unknown[] {
    return sqlite.prepare('SELECT title FROM items ORDER BY id').all()
        .map(row => row.title);
}

describe('backup', () => {
    it('takes every table of the person to another device', async () => {
        const from = device();
        const to = device();
        from.sqlite.exec(`
            INSERT INTO prefs (key, value) VALUES ('goal', 'read');
            INSERT INTO activity_log (kind) VALUES ('opened');
            INSERT INTO items (id, title) VALUES ('a', 'first');
        `);
        const saved = await readTables(from.db);
        await mergeTables(to.db, JSON.parse(JSON.stringify(saved)));
        assert.deepEqual(
            JSON.stringify(await readTables(to.db)), JSON.stringify(saved)
        );
    });

    it('keeps what was made on the device before the restore', async () => {
        const { sqlite, db } = device();
        sqlite.exec(`
            INSERT INTO items (id, title) VALUES ('a', 'newer here');
            INSERT INTO items (id, title) VALUES ('b', 'made signed out');
        `);
        await mergeTables(db, {
            items: [
                { id: 'a', title: 'older in the cloud' },
                { id: 'c', title: 'only in the cloud' }
            ]
        });
        assert.deepEqual(
            titles(sqlite),
            ['newer here', 'made signed out', 'only in the cloud']
        );
    });

    it('refuses a column that is not a name', async () => {
        const { db } = device();
        await assert.rejects(
            mergeTables(db, { items: [{ 'id) --': 'a' }] }),
            /Invalid backup/
        );
    });
});

describe('restore once', () => {
    function cloud() {
        const state = { done: false, online: true, restores: 0 };
        const ask = () => restoreOnce({
            isDone: async () => state.done,
            restore: async () => {
                state.restores += 1;
                if (!state.online) {
                    throw new Error('offline');
                }
                return true;
            },
            markDone: async () => {
                state.done = true;
            }
        });
        return { state, ask };
    }

    it('two at the same time share one restore', async () => {
        const { state, ask } = cloud();
        assert.deepEqual(await Promise.all([ask(), ask()]), [true, true]);
        assert.equal(await ask(), false);
        assert.equal(state.restores, 1);
    });

    it('one that failed is tried again', async () => {
        const { state, ask } = cloud();
        state.online = false;
        await assert.rejects(ask(), /offline/);
        assert.equal(state.done, false);
        state.online = true;
        assert.equal(await ask(), true);
    });
});
