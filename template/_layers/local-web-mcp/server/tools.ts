import type { Knex } from 'knex';
import { prettifyError, z, ZodError } from 'zod';
import type { ErrorCode } from '../shared/errors.js';
import { STATUSES } from '../shared/items.js';
import { HttpError } from './errors.js';
import { ItemModel } from './models/items.js';
import { itemInput } from './routes/items.js';

// What an AI can do here. The AI app the person connects over MCP gets
// this list, and the page of the app shows it: a tool added here is in
// both. There is no tool that deletes: what an AI changed by mistake is
// changed back, and what is gone is not.

/** One thing an AI can do, with the shape of what it takes. */
export interface Tool {
    name: string;
    /**
     * For the AI, which may have never seen this app: what it does,
     * when to use it, what comes back and what usually comes next.
     */
    about: string;
    input: z.ZodType;
    /** It changes something. The others only read. */
    changes: boolean;
    run(input: unknown, signal: AbortSignal): Promise<unknown>;
}

/**
 * The shape a tool takes, as JSON Schema. As it goes in: what has a
 * default is not required of who calls.
 */
export function takes(tool: Tool): object {
    // Some AI apps refuse a schema that names its own draft.
    const { $schema: _draft, ...rest } = z.toJSONSchema(
        tool.input, { io: 'input' }
    );
    return rest;
}

// What to do about a failure, for an AI that reads only this line.
const NEXT: Partial<Record<ErrorCode, string>> = {
    notFound: 'Ids come from find_items, never from memory: call it first',
    invalid: 'The input does not have the shape this tool takes'
};

/** A failure in one line: its code, why, and what to do next. */
export function failure(err: unknown): string {
    if (err instanceof ZodError) {
        return `invalid: ${prettifyError(err)}\n${NEXT.invalid}`;
    }
    if (err instanceof HttpError) {
        return [`${err.code}:`, err.detail && `${err.detail}.`, NEXT[err.code]]
            .filter(Boolean).join(' ');
    }
    return `internal: ${err instanceof Error ? err.message : String(err)}`;
}

/** A tool that gets its input already checked, in the shape it asked. */
export function tool<T>(
    one: Omit<Tool, 'input' | 'run' | 'changes'> & {
        input: z.ZodType<T>;
        changes?: boolean;
        run: (input: T, signal: AbortSignal) => Promise<unknown>;
    }
): Tool {
    return {
        ...one,
        changes: !!one.changes,
        run: (input, signal) => one.run(one.input.parse(input), signal)
    };
}

const id = z.uuid().describe('of an item, as find_items gives it');

/** Every tool, over this database. A new one is one entry here. */
export function makeTools(db: Knex): Tool[] {
    const items = new ItemModel(db);

    return [
        tool({
            name: 'find_items',
            about: 'Lists the items, the ones due first. `search` looks in '
                + 'the name and the notes, `status` keeps one status. It '
                + 'gives `rows`, each with its `id`, the `total` and the '
                + '`counts` by status. Start here: the other tools take an '
                + 'id from it.',
            input: z.object({
                search: z.string().trim().optional(),
                status: z.enum(STATUSES).optional(),
                page: z.number().int().min(1).default(1),
                limit: z.number().int().min(1).max(100).default(20)
            }),
            run: input => items.list(input)
        }),
        tool({
            name: 'add_item',
            about: 'Creates an item and gives it back, with its `id`. Only '
                + '`name` is needed: it starts as "todo", with no notes '
                + 'and no due date. Look with find_items first, so that '
                + 'nothing is added twice.',
            changes: true,
            input: itemInput.extend({
                status: itemInput.shape.status.default('todo'),
                notes: itemInput.shape.notes.default(''),
                due_on: itemInput.shape.due_on.default(null)
            }),
            run: input => items.create(input)
        }),
        tool({
            name: 'change_item',
            about: 'Changes one item and gives it back: send its `id` and '
                + 'only the fields to change. A new `status` moves it, '
                + '`due_on` takes a day like "2026-12-31", or null for '
                + 'none. `notes` replaces the notes: to add to them, send '
                + 'the old ones too.',
            changes: true,
            input: itemInput.partial().extend({ id }),
            run: ({ id, ...changes }) => items.update(id, changes)
        })
    ];
}
