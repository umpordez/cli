import { z } from 'zod';
import config from '../config';
import i18n, { getCurrentLocale } from '../i18n';

export interface ApiError extends Error {
    status?: number;
    payload?: unknown;
}

interface FetchApiOptions extends Omit<RequestInit, 'body'> {
    body?: unknown;
    token?: string | null;
    timeoutMs?: number;
}

const DEFAULT_TIMEOUT = 15_000;

const failure = z.object({ message: z.string() });

function bodyOf(text: string): unknown {
    if (!text) {
        return null;
    }
    try {
        return JSON.parse(text);
    } catch (err) {
        if (!(err instanceof SyntaxError)) {
            throw err;
        }
        return text;
    }
}

function errorOf(status: number, payload: unknown): ApiError {
    const { data } = failure.safeParse(payload);
    return Object.assign(
        new Error(data?.message ?? i18n.t('errors.generic')),
        { status, payload }
    );
}

export async function fetchApi<T>(
    path: string,
    schema: z.ZodType<T>,
    opts: FetchApiOptions = {}
): Promise<T> {
    const { body, token, timeoutMs = DEFAULT_TIMEOUT, headers, ...rest } = opts;
    const url = path.startsWith('http')
        ? path
        : `${config.baseApiUrl}${path}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const finalHeaders: Record<string, string> = {
        Accept: 'application/json',
        'Accept-Language': getCurrentLocale(),
        ...(headers as Record<string, string> | undefined)
    };

    const isJson = body !== undefined && !(body instanceof FormData);
    if (isJson) {
        finalHeaders['Content-Type'] = 'application/json';
    }
    if (token) {
        finalHeaders.Authorization = `Bearer ${token}`;
    }

    let response: Response;
    try {
        response = await fetch(url, {
            ...rest,
            headers: finalHeaders,
            ...body !== undefined && {
                body: isJson ? JSON.stringify(body) : body as FormData
            },
            signal: controller.signal
        });
    } finally {
        clearTimeout(timer);
    }

    const payload = bodyOf(await response.text());

    if (!response.ok) {
        throw errorOf(response.status, payload);
    }

    return schema.parse(payload);
}
