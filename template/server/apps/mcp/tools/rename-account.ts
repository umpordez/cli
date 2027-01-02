import { z } from 'zod';
import { nameField, uuidField } from '#apps-shared/schemas.js';
import { demandAccount, userTool } from './toolkit.js';

export const renameAccount = userTool({
    name: 'rename_account',
    about: 'Gives an account another name. Only its owner or a manager '
        + 'can. Everyone in the account sees the new name.',
    input: z.object({
        account_id: uuidField.describe('An id from list_accounts'),
        name: nameField
    }),
    output: z.object({ id: z.string(), name: z.string() }),
    changes: true,
    run: async ({ account_id: accountId, name }, caller) => {
        await demandAccount(caller, accountId, 'owner', 'manager');
        return caller.context.account.update(accountId, { name });
    }
});
