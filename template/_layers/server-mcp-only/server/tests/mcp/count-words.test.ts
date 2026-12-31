import assert from 'node:assert/strict';
import { test } from 'node:test';
import { call } from './helpers.js';
import { countWords } from '#apps/mcp/tools/count-words.js';

test('count_words: words, characters, lines and minutes', async () => {
    assert.deepEqual(
        await call(countWords, { text: 'one two\nthree  ação' }),
        { words: 4, characters: 19, lines: 2, minutes: 0.1 }
    );
    assert.deepEqual(
        await call(countWords, { text: '' }),
        { words: 0, characters: 0, lines: 0, minutes: 0 }
    );
});

test('count_words: refuses what is not a text', async () => {
    await assert.rejects(call(countWords, { text: 7 }));
    await assert.rejects(call(countWords, {}));
    assert.equal(countWords.changes, false);
});
