import { z } from 'zod';
import { userTool } from './toolkit.js';

export const listAccounts = userTool({
    name: 'list_accounts',
    about: 'The accounts of {{PROJECT_NAME}} this person can open, with '
        + 'their role in each. Every other tool takes an `account_id` '
        + 'from here.',
    input: z.object({}),
    output: z.object({
        accounts: z.array(z.object({
            id: z.string(),
            name: z.string(),
            status: z.string(),
            role: z.string()
        }))
    }),
    changes: false,
    run: async (_input, { context, user }) => {
        const accounts = await context.user.getAccounts(user.id);
        return {
            accounts: accounts.map(({ account, role }) => ({
                ...account, role
            }))
        };
    }
});
