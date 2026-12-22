import { z } from 'zod';
import { tool, type Api, type Tool } from '../kit.js';

const health = z.object({ ok: z.boolean(), message: z.string().default('') });

export function apiStatus(api: Api): Tool {
    return tool({
        name: 'api_status',
        about: 'Says whether the API of {{PROJECT_NAME}} and its database '
            + 'answer. It takes nothing and changes nothing. When it fails '
            + 'as `unavailable`, no other tool that reads from the API '
            + 'will work until the person starts it.',
        input: z.object({}),
        output: z.object({
            up: z.boolean(),
            message: z.string()
        }),
        run: async (_input, signal) => {
            const { ok, message } = health.parse(
                await api.get('/site/health', signal)
            );
            return { up: ok, message };
        }
    });
}
