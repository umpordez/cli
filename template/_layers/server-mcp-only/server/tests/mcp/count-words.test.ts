import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_SIGNAL } from './helpers.js';
import { countWords } from '#mcp/tools/count-words.js';

test('count_words: words, characters, lines and minutes', async () => {
    assert.deepEqual(
        await countWords.run({ text: 'one two\nthree  ação' }, NO_SIGNAL),
        { words: 4, characters: 19, lines: 2, minutes: 0.1 }
    );
    assert.deepEqual(
        await countWords.run({ text: '' }, NO_SIGNAL),
        { words: 0, characters: 0, lines: 0, minutes: 0 }
    );
});

test('count_words: refuses what is not a text', async () => {
    await assert.rejects(countWords.run({ text: 7 }, NO_SIGNAL));
    await assert.rejects(countWords.run({}, NO_SIGNAL));
    assert.equal(countWords.changes, false);
});
