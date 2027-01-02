import { z } from 'zod';

export const NAME = '{{PROJECT_SLUG}}-mcp';

const HEALTH_TIMEOUT = 1500;

const health = z.object({ app: z.string() });

const isNoAnswer = (err: unknown): boolean => err instanceof TypeError
    || err instanceof SyntaxError || err instanceof DOMException;

export async function isMcpUp(port: number): Promise<boolean> {
    try {
        const response = await fetch(`http://127.0.0.1:${port}/health`, {
            signal: AbortSignal.timeout(HEALTH_TIMEOUT)
        });
        return health.safeParse(await response.json()).data?.app === NAME;
    } catch (err) {
        if (isNoAnswer(err)) {
            return false;
        }
        throw err;
    }
}
