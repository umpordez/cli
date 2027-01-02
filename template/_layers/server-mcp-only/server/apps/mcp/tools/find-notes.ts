import { z } from 'zod';
import { tool, type NoteStore, type Tool } from './toolkit.js';

export function findNotes(notes: NoteStore): Tool {
    return tool({
        name: 'find_notes',
        about: 'Lists the notes this server keeps, by id. `search` keeps '
            + 'the ones with it in the id or the title. It gives `notes`, '
            + 'each with its `id`, `title` and size, a page at a time, and '
            + 'the `total` found. Start here: read_note takes an id from it.',
        input: z.object({
            search: z.string().trim().max(100).default(''),
            page: z.number().int().min(1).default(1),
            limit: z.number().int().min(1).max(50).default(20)
        }),
        output: z.object({
            notes: z.array(z.object({
                id: z.string(),
                title: z.string(),
                bytes: z.number().int()
            })),
            total: z.number().int(),
            page: z.number().int(),
            total_pages: z.number().int()
        }),
        changes: false,
        run: async ({ search, page, limit }) => {
            const wanted = search.toLowerCase();
            const found = (await notes.list()).filter(note =>
                `${note.id}\n${note.title}`.toLowerCase().includes(wanted));
            return {
                notes: found.slice((page - 1) * limit, page * limit),
                total: found.length,
                page,
                total_pages: Math.ceil(found.length / limit)
            };
        }
    });
}
