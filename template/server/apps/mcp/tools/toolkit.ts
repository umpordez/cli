import type { z } from 'zod';
import type Context from '#core/context.js';
import type { User } from '#shared/user.js';
import { demandRole } from '#core/roles.js';
import type { AccountRole } from '#shared/role.js';
import { tool, type Tool } from '../runtime/tool.js';

export interface Caller {
    context: Context;
    user: User;
}

export type FindCaller = () => Promise<Caller>;

export type UserTool = (findCaller: FindCaller) => Tool;

export function userTool<In, Out>({ run, ...one }: {
    name: string;
    about: string;
    input: z.ZodType<In>;
    output: z.ZodType<Out>;
    changes: boolean;
    run: (input: In, caller: Caller, signal: AbortSignal) => Promise<Out>;
}): UserTool {
    return findCaller => tool({
        ...one,
        run: async (input, signal) => run(input, await findCaller(), signal)
    });
}

export async function demandAccount(
    { context, user }: Caller,
    accountId: string,
    ...roles: AccountRole[]
): Promise<void> {
    const role = await context.user.demandAccount(user, accountId);
    if (roles.length) {
        demandRole(role, ...roles);
    }
}
