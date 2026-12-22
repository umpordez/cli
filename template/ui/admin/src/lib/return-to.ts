const PARAM = 'next';

export function safeReturnTo(value: string | null): string | null {
    if (!value || !/^\/[^/\\]/.test(value) || value.startsWith('/login')) {
        return null;
    }
    try {
        const { origin } = new URL(value, window.location.origin);
        return origin === window.location.origin ? value : null;
    } catch (err) {
        console.error('[return-to] not a path', err);
        return null;
    }
}

export function loginUrl(): string {
    const { pathname, search } = window.location;
    const next = safeReturnTo(`${pathname}${search}`);
    return next ? `/login?${new URLSearchParams({ [PARAM]: next })}` : '/login';
}

export function returnTo(): string | null {
    return safeReturnTo(
        new URLSearchParams(window.location.search).get(PARAM)
    );
}
