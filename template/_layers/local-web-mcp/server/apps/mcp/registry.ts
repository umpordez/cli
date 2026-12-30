import { VERSION } from '#core/package.js';
import { explain } from './explain.js';
import { GUIDE, PROMPTS } from './prompts.js';
import type { Parts } from './runtime/server.js';
import type { Tool } from './runtime/tool.js';

export type ExplainDatabase = (err: unknown) => string | undefined;

export function makeParts(
    tools: Tool[], explainDatabase?: ExplainDatabase
): Parts {
    return {
        name: '{{PROJECT_SLUG}}',
        version: VERSION,
        guide: GUIDE,
        explain: err => explainDatabase?.(err) ?? explain(err),
        tools,
        prompts: PROMPTS
    };
}
