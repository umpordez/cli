export class TimeoutError extends Error {
    constructor(what: string, ms: number) {
        super(`${what} took longer than ${ms} ms`);
        this.name = 'TimeoutError';
    }
}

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

export function yieldToUi(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
}
