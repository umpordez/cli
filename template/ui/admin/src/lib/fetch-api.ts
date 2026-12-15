import i18n, { getCurrentLocale } from '@/i18n';
import { API_BASE_URL } from './config';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function toQueryString(params: object): string {
    const entries = Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => [key, String(value)]);
    return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

/**
 * Calls the API and returns its JSON. Anything else — no connection,
 * an error status, `ok: false` — throws an Error whose message is
 * already in the user's language, ready for a toast.
 *
 * @param path - after `/api/`, e.g. `admin/users`
 * @param body - query string on GET; JSON or FormData otherwise
 */
export default async function fetchApi<T = { ok: boolean }>(
    path: string,
    body?: object | null,
    method: Method = 'GET'
): Promise<T> {
    const isForm = body instanceof FormData;
    const hasBody = method !== 'GET' && !!body;
    const query = method === 'GET' && body ? toQueryString(body) : '';

    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}/api/${path}${query}`, {
            method,
            credentials: 'include',
            headers: {
                Accept: 'application/json',
                'Accept-Language': getCurrentLocale(),
                ...(hasBody && !isForm
                    && { 'Content-Type': 'application/json' })
            },
            body: !hasBody ? null : isForm ? body : JSON.stringify(body)
        });
    } catch (err) {
        console.error(err);
        throw new Error(i18n.t('errors.network'), { cause: err });
    }

    const data = await response.json().catch(err => {
        console.error(err);
        return { ok: false };
    });

    // Session gone. On login, a 401 is just a wrong password.
    if (response.status === 401 && path !== 'login') {
        clearSession();
        window.location.href = '/login';
    }
    if (!response.ok || data.ok === false) {
        throw new Error(data.message || i18n.t('errors.generic'));
    }
    return data;
}

/** Forget what the browser cached about the signed-in user. */
export function clearSession(): void {
    sessionStorage.clear();
    localStorage.removeItem('user');
    localStorage.removeItem('lastAccountId');
}
