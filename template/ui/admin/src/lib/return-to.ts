// After signing in, people go back to the page they asked for:
// `/login?next=/account/123/members`.

const PARAM = 'next';

/**
 * `value` when it is a page of this app, otherwise null. Anything that
 * could leave the site (`//host`, `https:`, `/\host`) is refused, so a
 * crafted link can't send people elsewhere after they sign in.
 */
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

/** `/login`, remembering the page that is open now. */
export function loginUrl(): string {
    const { pathname, search } = window.location;
    const next = safeReturnTo(`${pathname}${search}`);
    return next ? `/login?${new URLSearchParams({ [PARAM]: next })}` : '/login';
}

/** Where the login page should go, if it was asked to come back. */
export function returnTo(): string | null {
    return safeReturnTo(
        new URLSearchParams(window.location.search).get(PARAM)
    );
}
