import { z } from 'zod';
import { tool } from './toolkit.js';

const WORDS_PER_MINUTE = 200;

export const countWords = tool({
    name: 'count_words',
    about: 'Counts the words, characters and lines of a text, and the '
        + 'minutes it takes to read. It reads nothing but the `text` it '
        + 'is given. Use it before promising a length.',
    input: z.object({
        text: z.string().max(200_000)
    }),
    output: z.object({
        words: z.number().int(),
        characters: z.number().int(),
        lines: z.number().int(),
        minutes: z.number()
    }),
    changes: false,
    run: async ({ text }) => {
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        return {
            words,
            characters: [...text].length,
            lines: text ? text.split('\n').length : 0,
            minutes: Math.ceil(words / WORDS_PER_MINUTE * 10) / 10
        };
    }
});
