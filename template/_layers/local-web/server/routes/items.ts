import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { STATUSES } from '../../shared/items.js';
import { ItemModel } from '../models/items.js';

const status = z.enum(STATUSES);
const params = z.object({ id: z.uuid() });

export const itemInput = z.object({
    name: z.string().trim().min(1).max(200),
    status,
    notes: z.string().max(10_000),
    due_on: z.iso.date().nullable()
});

const filters = z.object({
    search: z.string().trim().optional(),
    status: status.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
});

/** Mounted on /api/items. Express 5 forwards what a handler throws. */
export function itemRoutes(db: Knex): Router {
    const router = Router();
    const items = new ItemModel(db);

    router.get('/', async (req, res) => {
        const page = await items.list(filters.parse(req.query));
        res.json({ ok: true, ...page });
    });

    router.post('/', async (req, res) => {
        const item = await items.create(itemInput.parse(req.body));
        res.status(201).json({ ok: true, item });
    });

    router.patch('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        const changes = itemInput.partial().parse(req.body);
        res.json({ ok: true, item: await items.update(id, changes) });
    });

    router.delete('/:id', async (req, res) => {
        await items.remove(params.parse(req.params).id);
        res.json({ ok: true });
    });

    return router;
}
