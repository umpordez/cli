import { z } from 'zod';
import { STATUSES } from '#contract/items.js';

export const itemStatus = z.enum(STATUSES);

export const itemInput = z.object({
    name: z.string().trim().min(1).max(200),
    status: itemStatus,
    notes: z.string().max(10_000),
    due_on: z.iso.date().nullable()
});
