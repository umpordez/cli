import { z } from 'zod';
import config from '../config';
import { getCurrentLocale } from '../i18n';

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

    let finalBody: BodyInit | undefined;
    if (body !== undefined) {
        if (body instanceof FormData) {
            finalBody = body;
        } else {
            finalHeaders['Content-Type'] = 'application/json';
            finalBody = JSON.stringify(body);
        }
    }

    if (token) {
        finalHeaders.Authorization = `Bearer ${token}`;
    }

    let response: Response;
    try {
        response = await fetch(url, {
            ...rest,
            headers: finalHeaders,
            ...finalBody !== undefined && { body: finalBody },
            signal: controller.signal
        });
    } finally {
        clearTimeout(timer);
    }

    const payload = bodyOf(await response.text());

    if (!response.ok) {
        const said = failure.safeParse(payload);
        const err: ApiError = new Error(
            said.success
                ? said.data.message
                : `Request failed with status ${response.status}`
        );
        err.status = response.status;
        err.payload = payload;
        throw err;
    }

    return schema.parse(payload);
}
