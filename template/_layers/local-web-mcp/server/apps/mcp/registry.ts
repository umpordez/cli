import { VERSION } from '#core/package.js';
import { explain } from './explain.js';
import { GUIDE, PROMPTS } from './prompts.js';
import type { McpDefinition } from './runtime/server.js';
import type { Tool } from './runtime/tool.js';

export type ExplainDatabase = (err: unknown) => string | null;

export function defineMcp(
    tools: Tool[], explainDatabase?: ExplainDatabase
): McpDefinition {
    return {
        name: '{{PROJECT_SLUG}}',
        version: VERSION,
        guide: GUIDE,
        explain: err => explainDatabase?.(err) ?? explain(err),
        tools,
        prompts: PROMPTS
    };
}
