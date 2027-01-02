import { z } from 'zod';

const MAX_NAME_CHARS = 64;
const MAX_LINE_CHARS = 300;

const named = z.object({
    method: z.string().catch(''),
    params: z.object({ name: z.string() }).optional().catch(undefined)
});

const safeName = (name: string): string =>
    name.slice(0, MAX_NAME_CHARS).replace(/[^\w./-]/g, '');

export const oneLine = (text: string): string =>
    text.slice(0, MAX_LINE_CHARS).replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ');

export function callName(message: object, fallback = 'unknown'): string {
    const { method, params } = named.parse(message);
    const tool = method === 'tools/call' ? params?.name : undefined;
    return [method || fallback, tool ?? ''].map(safeName).join(' ').trimEnd();
}
