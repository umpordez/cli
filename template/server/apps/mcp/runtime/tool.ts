import type { z } from 'zod';

export interface Tool {
    name: string;
    about: string;
    input: z.ZodType;
    output?: z.ZodType;
    changes: boolean;
    run(input: unknown, signal: AbortSignal): Promise<unknown>;
}

export function tool<In, Out = unknown>(
    one: Omit<Tool, 'input' | 'output' | 'run'> & {
        input: z.ZodType<In>;
        output?: z.ZodType<Out>;
        run: (input: In, signal: AbortSignal) => Promise<Out>;
    }
): Tool {
    return {
        ...one,
        run: async (input, signal) => one.run(input as In, signal)
    };
}
