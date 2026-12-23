import type { z } from 'zod';
import type Context from '#core/context.js';
import { ForbiddenError } from '#core/errors.js';
import type { User } from '#core/models/auth.js';
import { tool, type Tool } from '../runtime/tool.js';

export interface Caller {
    context: Context;
    user: User;
}

export type Who = () => Promise<Caller>;

export type UserTool = (who: Who) => Tool;

export function userTool<In, Out>({ run, ...one }: {
    name: string;
    about: string;
    input: z.ZodType<In>;
    output: z.ZodType<Out>;
    changes: boolean;
    run: (input: In, caller: Caller, signal: AbortSignal) => Promise<Out>;
}): UserTool {
    return who => tool({
        ...one,
        run: async (input, signal) => run(input, await who(), signal)
    });
}

export async function accountOf(
    { context, user }: Caller,
    accountId: string,
    ...roles: ('owner' | 'manager' | 'user')[]
): Promise<{ id: string; role: string }> {
    const found = await context.user.getAccount(
        user.id, accountId, user.role
    );
    if (!found) {
        throw new ForbiddenError('accountForbidden');
    }
    const allowed: string[] = ['admin', ...roles];
    if (roles.length && !allowed.includes(found.role)) {
        throw new ForbiddenError();
    }
    return { id: accountId, role: found.role };
}
