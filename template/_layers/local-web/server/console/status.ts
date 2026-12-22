import type { Knex } from 'knex';
import { STATUSES, type Status as ItemStatus } from '../../shared/items.js';
import { whoIsOn } from './checks.js';
import { ago, count, dim } from './terminal.js';

// Where things stand, in a few lines: what the `status` command says,
// with nothing started.

export interface Status {
    /** How many items there are in each status. */
    items: Record<ItemStatus, number>;
    /** When one was last created or changed. */
    changed: Date | null;
    /** The site answers on its port. */
    up: boolean;
}

// The terminal speaks English: see "Rules" in AGENTS.md.
const NAMES: Record<ItemStatus, string> = {
    todo: 'to do', doing: 'doing', done: 'done'
};

/** One query and one request: nothing waits for this. */
export async function readStatus(db: Knex, port: number): Promise<Status> {
    const [{ rows }, who] = await Promise.all([
        db.raw<{
            rows: { status: ItemStatus; count: number; changed: Date }[];
        }>(`
            SELECT status, count(*)::int AS count,
                max(utc_updated_on) AS changed
            FROM items
            GROUP BY status
        `),
        whoIsOn(port)
    ]);
    const times = rows.map(({ changed }) => changed.getTime());
    return {
        items: Object.fromEntries(STATUSES.map(status => [
            status, rows.find(row => row.status === status)?.count ?? 0
        ])) as Record<ItemStatus, number>,
        changed: times.length ? new Date(Math.max(...times)) : null,
        up: who === 'us'
    };
}

/** One line of `status`: what it is about, and how it stands. */
export const statusLine = (name: string, text: string): string =>
    `  ${dim(name.padEnd(9))}${text}`;

export function statusLines({ items, changed, up }: Status): string[] {
    const some = STATUSES.filter(status => items[status])
        .map(status => `${items[status].toLocaleString('en-US')} `
            + NAMES[status]);
    const total = Object.values(items).reduce((sum, n) => sum + n, 0);
    return [
        statusLine('Items', some.length
            ? `${count(total, 'item')}: ${some.join(', ')}`
            : 'none yet'),
        ...changed ? [statusLine('Changed', ago(changed))] : [],
        statusLine(
            'Site', up ? 'open' : 'closed. To open it: {{PROJECT_SLUG}}'
        )
    ];
}
