import i18n, { getCurrentLocale } from '@/i18n';
import { API_BASE_URL } from './config';
import { loginUrl } from './return-to';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * What fetchApi() throws. `message` is already in the user's language,
 * ready for a toast.
 */
export class ApiError extends Error {
    /** HTTP status; 0 when the request never got an answer. */
    status: number;
    /** Same in every language, e.g. `emailInUse`: branch on this. */
    code: string;
    /** What the API refused in a form, one entry per field. */
    fields: { field: string; message: string }[];

    constructor(
        message: string,
        status: number,
        code: string,
        fields: ApiError['fields'] = []
    ) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.fields = fields;
    }
}

/**
 * The message of each refused field, by name:
 *
 *   const errors = fieldErrors(save.error);
 *   <Field label={...} error={errors.email} />
 */
export function fieldErrors(error: unknown): Record<string, string> {
    if (!(error instanceof ApiError)) {
        return {};
    }
    return Object.fromEntries(
        error.fields.map(({ field, message }) => [field, message])
    );
}

// Answers that don't come from the API (nginx refusing a big upload,
// the API down behind it) have no message: these stand in.
function fallbackMessage(status: number): string {
    if (status === 413) {
        return i18n.t('errors.tooLarge');
    }
    if (status === 429) {
        return i18n.t('errors.tooManyRequests');
    }
    if (status >= 502 && status <= 504) {
        return i18n.t('errors.unavailable');
    }
    return i18n.t('errors.generic');
}

function toQueryString(params: object): string {
    const entries = Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => [key, String(value)]);
    return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

/**
 * Calls the API and returns its JSON. Anything else (no connection, an
 * error status, `ok: false`) throws an ApiError.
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
        throw new ApiError(i18n.t('errors.network'), 0, 'network');
    }

    const data = await response.json().catch(err => {
        console.error(err);
        return { ok: false };
    });

    // Session gone. On login, a 401 is just a wrong password.
    if (response.status === 401 && path !== 'login') {
        clearSession();
        window.location.href = loginUrl();
    }
    if (!response.ok || data.ok === false) {
        throw new ApiError(
            data.message || fallbackMessage(response.status),
            response.status,
            data.code || 'unknown',
            data.errors
        );
    }
    return data;
}

/** Forget what the browser cached about the signed-in user. */
export function clearSession(): void {
    sessionStorage.clear();
    localStorage.removeItem('user');
    localStorage.removeItem('lastAccountId');
}
