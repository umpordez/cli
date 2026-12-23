import { z } from 'zod';
import { ToolError } from '../errors.js';

export const API_URL_ENV = '{{ENV_PREFIX}}_MCP_API_URL';

const TIMEOUT = 5000;
const START_IT = 'The person starts it with ./dev.sh, at the root of the '
    + 'project. Then call this again';

const variables = z.object({
    {{ENV_PREFIX}}_MCP_API_URL: z.url({ protocol: /^https?$/ })
        .default('http://localhost:{{SITE_API_PORT}}')
});

export function readApiUrl(env: NodeJS.ProcessEnv): string {
    const set = Object.fromEntries(
        Object.entries(env).filter(([, value]) => value !== '')
    );
    return variables.parse(set).{{ENV_PREFIX}}_MCP_API_URL;
}

export interface Api {
    get(pathname: string, signal?: AbortSignal): Promise<unknown>;
}

export class HttpApi implements Api {
    private readonly origin: string;

    constructor(baseUrl: string, private readonly timeout = TIMEOUT) {
        this.origin = new URL(baseUrl).origin;
    }

    async get(pathname: string, signal?: AbortSignal): Promise<unknown> {
        const url = new URL(pathname, this.origin);
        if (url.origin !== this.origin) {
            throw new Error(`${pathname} is not a path of ${this.origin}`);
        }
        const limits = [AbortSignal.timeout(this.timeout)];
        if (signal) {
            limits.push(signal);
        }
        let response: Response;
        try {
            response = await fetch(url, {
                headers: { Accept: 'application/json' },
                redirect: 'error',
                signal: AbortSignal.any(limits)
            });
        } catch (err) {
            signal?.throwIfAborted();
            console.error(`[api] GET ${url.pathname} did not answer`, err);
            throw new ToolError(
                'unavailable',
                `The API of {{PROJECT_NAME}} does not answer at ${this.origin}`,
                START_IT
            );
        }
        if (!response.ok) {
            throw new ToolError(
                'unavailable',
                `The API answered ${response.status} to ${url.pathname}`
            );
        }
        return response.json();
    }
}
