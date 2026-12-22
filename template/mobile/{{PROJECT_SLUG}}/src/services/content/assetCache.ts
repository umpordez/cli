import { fetchApi } from '../fetch-api';
import { signedHeaders } from './signing';

interface SignResponse {
    ok: boolean;
    url: string;
    size?: number;
    message?: string;
}

const PRESIGN_TTL_MS = 55 * 60 * 1000;
const _cache = new Map<string, { url: string; expiresAt: number }>();

async function fetchPresigned(contentPath: string): Promise<string> {
    const res = await fetchApi<SignResponse>('/api/content/sign', {
        method: 'POST',
        body: { path: contentPath },
        headers: signedHeaders(contentPath) as
            unknown as Record<string, string>
    });
    if (!res.ok || !res.url) {
        const err = new Error(res.message ?? 'Sign failed') as Error & {
            status?: number;
        };
        throw err;
    }
    return res.url;
}

export async function getAssetUrl(contentPath: string): Promise<string> {
    const cached = _cache.get(contentPath);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.url;
    }

    let url: string;
    try {
        url = await fetchPresigned(contentPath);
    } catch (err) {
        const status = (err as { status?: number }).status;
        if (status && status < 500) {
            throw err;
        }
        await new Promise(r => setTimeout(r, 500));
        url = await fetchPresigned(contentPath);
    }

    _cache.set(contentPath, {
        url,
        expiresAt: Date.now() + PRESIGN_TTL_MS
    });
    return url;
}

export function clearAssetCache(): void {
    _cache.clear();
}
