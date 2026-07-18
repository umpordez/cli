import type Context from '#core/context.js';

declare global {
    // Express augmentation has to live in the global `Express`
    // namespace — module syntax can't reach it.
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Express {
        interface Request {
            context: Context;
            user?: {
                id: string;
                email: string;
                name: string;
                role: string;
                utc_created_on: string;
            };
            accountId?: string;
            accountRole?: string;
        }
    }
}

export {};
