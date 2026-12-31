import type { Knex } from 'knex';
import {
    STATUSES,
    type Item,
    type ItemChanges,
    type ItemFilters,
    type ItemInput,
    type ItemPage,
    type Status
} from '#contract/items.js';
import { one } from '#core/db.js';
import { HttpError } from '#core/errors.js';

export class ItemModel {
    constructor(private readonly db: Knex) {}

    private matching(search: ItemFilters['search']) {
        return this.db<Item>('items').where(query => {
            if (search) {
                const text = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
                query.whereILike('name', text).orWhereILike('notes', text);
            }
        });
    }

    async list(filters: ItemFilters): Promise<ItemPage> {
        const { search, status, page, limit } = filters;

        const groups = await this.matching(search)
            .select('status').count('* as count').groupBy('status') as
            unknown as { status: Status; count: string }[];
        const counts = Object.fromEntries(STATUSES.map(s => [
            s, Number(groups.find(g => g.status === s)?.count ?? 0)
        ])) as Record<Status, number>;
        const total = status
            ? counts[status]
            : Object.values(counts).reduce((sum, n) => sum + n, 0);

        const rows = await this.matching(search)
            .modify(query => {
                if (status) {
                    query.where({ status });
                }
            })
            .orderByRaw('due_on ASC NULLS LAST, utc_created_on DESC, id')
            .limit(limit)
            .offset((page - 1) * limit);

        return {
            rows, total, page, limit, counts,
            totalPages: Math.ceil(total / limit)
        };
    }

    async create(input: ItemInput): Promise<Item> {
        return one(await this.db<Item>('items')
            .insert(input).returning('*'));
    }

    async update(id: string, changes: ItemChanges): Promise<Item> {
        const [item] = await this.db('items')
            .where({ id })
            .update({ ...changes, utc_updated_on: this.db.fn.now() })
            .returning('*');
        if (!item) {
            throw new HttpError('notFound', 404);
        }
        return item;
    }

    async remove(id: string): Promise<void> {
        if (!await this.db('items').where({ id }).delete()) {
            throw new HttpError('notFound', 404);
        }
    }
}
