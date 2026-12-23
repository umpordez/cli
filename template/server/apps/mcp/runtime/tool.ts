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
    one: Omit<Tool, 'input' | 'output' | 'run' | 'changes'> & {
        input: z.ZodType<In>;
        output?: z.ZodType<Out>;
        changes?: boolean;
        run: (input: In, signal: AbortSignal) => Promise<Out>;
    }
): Tool {
    return {
        ...one,
        changes: !!one.changes,
        run: async (input, signal) =>
            one.run(one.input.parse(input), signal)
    };
}
