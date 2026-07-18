import { API_BASE_URL } from './config';

export { API_BASE_URL };

// Default response envelope. API payloads carry arbitrary extra
// fields; callers narrow them via the generic parameter.
export interface ApiResponse {
    ok: boolean;
    message?: string;
    [key: string]: unknown;
}

class FetchApi {
    private abortController?: AbortController;
    public error: Error | null = null;
    public isLoading = false;

    constructor(abortController?: AbortController) {
        this.abortController = abortController;
    }

    async doRequest<T>(
        url: string,
        body: unknown,
        method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        headers: Record<string, string> = {}
    ): Promise<T> {
        const isFormData = body instanceof FormData;

        if (!isFormData) {
            headers['Accept'] = 'application/json';
            headers['Content-Type'] = 'application/json';
        }

        let parsedBody = body;
        if (parsedBody && typeof parsedBody === 'string') {
            try {
                parsedBody = JSON.parse(parsedBody);
            } catch {
                // Keep original string if parse fails
            }
        }

        let requestUrl = `${API_BASE_URL}/api/${url}`;
        let requestBody: string | FormData | null = null;

        if (method === 'GET' && parsedBody && typeof parsedBody === 'object') {
            const params = new URLSearchParams();
            const entries = Object.entries(
                parsedBody as Record<string, unknown>
            );
            for (const [key, val] of entries) {
                if (val !== undefined && val !== null) {
                    params.append(key, String(val));
                }
            }
            const qs = params.toString();
            if (qs) {
                requestUrl = `${requestUrl}?${qs}`;
            }
        } else if (method !== 'GET' && parsedBody) {
            requestBody = isFormData
                ? (parsedBody as FormData)
                : JSON.stringify(parsedBody);
        }

        const errorStack = new Error();

        try {
            this.isLoading = true;

            const response = await fetch(requestUrl, {
                method,
                credentials: 'include',
                headers,
                body: requestBody,
                signal: this.abortController?.signal
            });

            if (response.ok) {
                return await response.json();
            }

            throw response;
        } catch (ex) {
            console.error(ex);
            // Either a thrown Response (HTTP error) or a network
            // error — narrow to the fields we read from both.
            const failure = ex as Error & {
                body?: unknown;
                status?: number;
                statusText?: string;
                json?: () => Promise<{
                    message?: string;
                    msg?: string;
                }>;
            };
            this.error = failure;

            if (failure.body && failure.json) {
                try {
                    const json = await failure.json();
                    failure.message =
                        json.message || json.msg || failure.message;
                } catch {
                    // ignore parse error
                }
            }

            if (failure.status === 401 || failure.status === 403) {
                if (!window.location.pathname.includes('/login')) {
                    sessionStorage.clear();
                    localStorage.removeItem('lastAccountId');
                    localStorage.removeItem('user');
                    window.location.href = '/login';
                }
            }

            errorStack.message =
                failure.message || failure.statusText || 'Erro de rede';
            throw errorStack;
        } finally {
            this.isLoading = false;
        }
    }
}

export default function fetchApi<T = ApiResponse>(
    url: string,
    body?: unknown,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
    headers?: Record<string, string>,
    abortController?: AbortController
): Promise<T> {
    const instance = new FetchApi(abortController);
    return instance.doRequest<T>(url, body, method, headers || {});
}
