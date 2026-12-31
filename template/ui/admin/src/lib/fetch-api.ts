import i18n, { getCurrentLocale } from '@/i18n';
import { API_BASE_URL } from './config';
import { loginUrl } from './return-to';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
    status: number;
    code: string;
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

export function fieldErrors(error: unknown): Record<string, string> {
    if (!(error instanceof ApiError)) {
        return {};
    }
    return Object.fromEntries(
        error.fields.map(({ field, message }) => [field, message])
    );
}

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

interface Answer {
    ok?: boolean;
    message?: string;
    code?: string;
    errors?: ApiError['fields'];
}

const SIGNED_OUT = ['login', 'signup', 'auth/refresh'];

let refreshing: Promise<boolean> | null = null;

async function askRefresh(): Promise<boolean> {
    try {
        const { ok } = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
            method: 'POST',
            credentials: 'include'
        });
        return ok;
    } catch (err) {
        console.error(err);
        return false;
    }
}

function refreshSession(): Promise<boolean> {
    refreshing ??= askRefresh().finally(() => {
        refreshing = null;
    });
    return refreshing;
}

async function readAnswer(response: Response): Promise<Answer> {
    try {
        return await response.json();
    } catch (err) {
        console.error(err);
        return { ok: false };
    }
}

async function send(
    path: string,
    body: object | null | undefined,
    method: Method
): Promise<{ response: Response; data: Answer }> {
    const isForm = body instanceof FormData;
    const hasBody = method !== 'GET' && !!body;
    const content = isForm ? body : JSON.stringify(body);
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
            body: hasBody ? content : null
        });
    } catch (err) {
        console.error(err);
        throw new ApiError(i18n.t('errors.network'), 0, 'network');
    }

    return { response, data: await readAnswer(response) };
}

export default async function fetchApi<T = { ok: boolean }>(
    path: string,
    body?: object | null,
    method: Method = 'GET'
): Promise<T> {
    let { response, data } = await send(path, body, method);

    const expired = response.status === 401 && !SIGNED_OUT.includes(path);
    if (expired && await refreshSession()) {
        ({ response, data } = await send(path, body, method));
    }

    if (response.status === 401 && !SIGNED_OUT.includes(path)) {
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
    return data as T;
}

export function clearSession(): void {
    sessionStorage.clear();
    localStorage.removeItem('user');
    localStorage.removeItem('lastAccountId');
}
