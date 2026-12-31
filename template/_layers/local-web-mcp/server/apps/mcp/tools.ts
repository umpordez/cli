import type { Knex } from 'knex';
import { z } from 'zod';
import { STATUSES } from '#shared/items.js';
import { ItemModel } from '#core/models/items.js';
import { itemInput, itemStatus } from '#apps-shared/schemas.js';
import { tool, type Tool } from './runtime/tool.js';

const itemOutput = itemInput.extend({ id: z.string() });

const id = z.uuid().describe('of an item, as find_items gives it');

export function makeTools(db: Knex): Tool[] {
    const items = new ItemModel(db);

    return [
        tool({
            name: 'find_items',
            about: 'Lists the items, the ones due first. `search` looks in '
                + 'the name and the notes, `status` keeps one status. It '
                + 'gives `items`, each with its `id`, a page at a time, the '
                + '`total` and the `counts` by status. Start here: the other tools take an '
                + 'id from it.',
            input: z.object({
                search: z.string().trim().optional(),
                status: z.enum(STATUSES).optional(),
                page: z.number().int().min(1).default(1),
                limit: z.number().int().min(1).max(100).default(20)
            }),
            output: z.object({
                items: z.array(itemOutput),
                total: z.number(),
                page: z.number(),
                total_pages: z.number(),
                counts: z.record(itemStatus, z.number())
            }),
            changes: false,
            run: async input => {
                const { rows, total, page, totalPages, counts } =
                    await items.list(input);
                return {
                    items: rows, total, page, total_pages: totalPages, counts
                };
            }
        }),
        tool({
            name: 'add_item',
            about: 'Creates an item and gives it back, with its `id`. Only '
                + '`name` is needed: it starts as "todo", with no notes '
                + 'and no due date. Look with find_items first, so that '
                + 'nothing is added twice.',
            input: itemInput.extend({
                status: itemInput.shape.status.default('todo'),
                notes: itemInput.shape.notes.default(''),
                due_on: itemInput.shape.due_on.default(null)
            }),
            output: itemOutput,
            changes: true,
            run: input => items.create(input)
        }),
        tool({
            name: 'change_item',
            about: 'Changes one item and gives it back: send its `id` and '
                + 'only the fields to change. A new `status` moves it, '
                + '`due_on` takes a day like "2026-12-31", or null for '
                + 'none. `notes` replaces the notes: to add to them, send '
                + 'the old ones too.',
            input: itemInput.partial().extend({ id }),
            output: itemOutput,
            changes: true,
            run: ({ id, ...changes }) => items.update(id, changes)
        })
    ];
}
