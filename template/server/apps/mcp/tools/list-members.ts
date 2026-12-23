import { z } from 'zod';
import { pageQuery, uuidField } from '#shared/schemas.js';
import { accountOf, userTool } from './kit.js';

export const listMembers = userTool({
    name: 'list_members',
    about: 'The people of an account, with name, email and role, a page at '
        + 'a time. search looks in the name and the email.',
    input: pageQuery.extend({
        account_id: uuidField.describe('An id from list_accounts')
    }),
    output: z.object({
        members: z.array(z.object({
            id: z.string(),
            name: z.string(),
            email: z.string(),
            role: z.string()
        })),
        total: z.number(),
        page: z.number(),
        total_pages: z.number()
    }),
    changes: false,
    run: async ({ account_id: accountId, ...asked }, caller) => {
        const { id } = await accountOf(caller, accountId);
        const { rows, total, page, totalPages } =
            await caller.context.account.listMembers(id, asked);
        return { members: rows, total, page, total_pages: totalPages };
    }
});
