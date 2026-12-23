import { z } from 'zod';
import '#core/env.js';

export const PORT_ENV = '{{ENV_PREFIX}}_MCP_PORT';

const text = z.string().trim().optional();

const variables = z.object({
    {{ENV_PREFIX}}_MCP_PORT: text
}).parse(process.env);

export const mcpEnv = {
    port: Number(variables.{{ENV_PREFIX}}_MCP_PORT || '{{MCP_PORT}}')
};
