import { z } from 'zod';

const LONGEST_NAME = 64;
const LONGEST_LINE = 300;

const named = z.object({
    method: z.string().catch(''),
    params: z.object({ name: z.string() }).optional().catch(undefined)
});

const safe = (name: string): string =>
    name.slice(0, LONGEST_NAME).replace(/[^\w./-]/g, '');

export const oneLine = (text: string): string =>
    text.slice(0, LONGEST_LINE).replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ');

export function callName(message: object, fallback = 'unknown'): string {
    const { method, params } = named.parse(message);
    const tool = method === 'tools/call' ? params?.name : undefined;
    return [method || fallback, tool ?? ''].map(safe).join(' ').trimEnd();
}
