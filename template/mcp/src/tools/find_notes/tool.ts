import { z } from 'zod';
import { tool, type NoteStore, type Tool } from '../kit.js';

export function findNotes(notes: NoteStore): Tool {
    return tool({
        name: 'find_notes',
        about: 'Lists the notes this server keeps, by id. `search` keeps '
            + 'the ones with it in the id or the title. It gives `notes`, '
            + 'each with its `id`, `title` and size, and the `total` '
            + 'found. Start here: read_note takes an id from it.',
        input: z.object({
            search: z.string().trim().max(100).default(''),
            limit: z.number().int().min(1).max(50).default(20)
        }),
        output: z.object({
            notes: z.array(z.object({
                id: z.string(),
                title: z.string(),
                bytes: z.number().int()
            })),
            total: z.number().int()
        }),
        run: async ({ search, limit }) => {
            const wanted = search.toLowerCase();
            const found = (await notes.list()).filter(note =>
                `${note.id}\n${note.title}`.toLowerCase().includes(wanted));
            return { notes: found.slice(0, limit), total: found.length };
        }
    });
}
