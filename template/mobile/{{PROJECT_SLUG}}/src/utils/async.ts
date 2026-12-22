/**
 * Small promise helpers for work the screen must never wait on
 * forever: a native event that never comes, a write stuck behind
 * another one.
 */

export class TimeoutError extends Error {
    constructor(what: string, ms: number) {
        super(`${what} took longer than ${ms} ms`);
        this.name = 'TimeoutError';
    }
}

/**
 * The promise, or a TimeoutError after `ms`. The work itself goes on:
 * only the wait for it stops.
 */
export function withTimeout<T>(
    work: Promise<T>,
    ms: number,
    what = 'work'
): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(what, ms)), ms);
    });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/**
 * The promise's value, or `fallback` after `ms` or on an error (the
 * error is logged; whoever owns the work reports it properly).
 */
export async function settleWithin<T, F>(
    work: Promise<T>,
    ms: number,
    fallback: F,
    what = 'work'
): Promise<T | F> {
    try {
        return await withTimeout(work, ms, what);
    } catch (err) {
        console.warn(`[async] ${what}: using the fallback`, err);
        return fallback;
    }
}

/** Lets the UI draw a frame before the next chunk of work. */
export function yieldToUi(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
}
