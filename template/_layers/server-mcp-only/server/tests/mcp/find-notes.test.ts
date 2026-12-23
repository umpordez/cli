import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { folderWith, NO_SIGNAL, notesIn, notesWith } from './helpers.js';
import { findNotes } from '#mcp/tools/find-notes.js';

test('find_notes: lists by id, and keeps what the search names', async t => {
    const tool = findNotes(notesWith(t, {
        'plan.txt': 'Plan for March\nship it',
        'ideas.txt': '\nIdeas',
        'Not A Note.txt': 'an id has no spaces',
        'secret.env': 'TOKEN=1'
    }));

    assert.deepEqual(await tool.run({}, NO_SIGNAL), {
        notes: [
            { id: 'ideas', title: 'Ideas', bytes: 6 },
            { id: 'plan', title: 'Plan for March', bytes: 22 }
        ],
        total: 2
    });
    assert.deepEqual(await tool.run({ search: 'MARCH' }, NO_SIGNAL), {
        notes: [{ id: 'plan', title: 'Plan for March', bytes: 22 }],
        total: 1
    });
    const one = await tool.run({ limit: 1 }, NO_SIGNAL) as {
        notes: object[]; total: number;
    };
    assert.equal(one.notes.length, 1);
    assert.equal(one.total, 2);
});

test('find_notes: a folder that is not there has no notes', async t => {
    const tool = findNotes(notesIn(path.join(folderWith(t, {}), 'gone')));
    assert.deepEqual(
        await tool.run({}, NO_SIGNAL), { notes: [], total: 0 }
    );
});
