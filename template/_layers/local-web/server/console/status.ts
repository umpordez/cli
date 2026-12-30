import type { Knex } from 'knex';
import { STATUSES, type Status as ItemStatus } from '#contract/items.js';
import { whoIsOn } from './checks.js';
import { ago, count } from './format.js';
import { dim } from './style.js';

export interface Status {
    items: Record<ItemStatus, number>;
    changed: Date | null;
    up: boolean;
}

const NAMES: Record<ItemStatus, string> = {
    todo: 'to do', doing: 'doing', done: 'done'
};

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
