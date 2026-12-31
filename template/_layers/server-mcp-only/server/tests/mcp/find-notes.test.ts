import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { call, folderWith, notesIn, notesWith } from './helpers.js';
import { findNotes } from '#apps/mcp/tools/find-notes.js';

test('find_notes: lists by id, and keeps what the search names', async t => {
    const tool = findNotes(notesWith(t, {
        'plan.txt': 'Plan for March\nship it',
        'ideas.txt': '\nIdeas',
        'Not A Note.txt': 'an id has no spaces',
        'secret.env': 'TOKEN=1'
    }));

    assert.deepEqual(await call(tool, {}), {
        notes: [
            { id: 'ideas', title: 'Ideas', bytes: 6 },
            { id: 'plan', title: 'Plan for March', bytes: 22 }
        ],
        total: 2, page: 1, total_pages: 1
    });
    assert.deepEqual(await call(tool, { search: 'MARCH' }), {
        notes: [{ id: 'plan', title: 'Plan for March', bytes: 22 }],
        total: 1, page: 1, total_pages: 1
    });
    assert.deepEqual(await call(tool, { limit: 1, page: 2 }), {
        notes: [{ id: 'plan', title: 'Plan for March', bytes: 22 }],
        total: 2, page: 2, total_pages: 2
    });
});

test('find_notes: a folder that is not there has no notes', async t => {
    const tool = findNotes(notesIn(path.join(folderWith(t, {}), 'gone')));
    assert.deepEqual(
        await call(tool, {}),
        { notes: [], total: 0, page: 1, total_pages: 0 }
    );
});
