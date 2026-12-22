import { z } from 'zod';

export interface Tool {
    name: string;
    about: string;
    input: z.ZodType;
    output?: z.ZodType;
    changes: boolean;
    run(input: unknown, signal: AbortSignal): Promise<unknown>;
}

function jsonSchema(shape: z.ZodType, io: 'input' | 'output'): object {
    const { $schema: _draft, ...rest } = z.toJSONSchema(shape, { io });
    return rest;
}

export function takes(tool: Tool): object {
    return jsonSchema(tool.input, 'input');
}

export function gives(tool: Tool): object | undefined {
    return tool.output && jsonSchema(tool.output, 'output');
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
