import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (text: string): Buffer =>
    createHash('sha256').update(text).digest();

export function bearerOf(header: string | null | undefined): string {
    return /^Bearer +(\S+) *$/i.exec(header ?? '')?.[1] ?? '';
}

export function isSameToken(given: string, expected: string): boolean {
    return timingSafeEqual(digest(given), digest(expected));
}
