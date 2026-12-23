import { z } from 'zod';
import '#core/env.js';

export const PORT_ENV = '{{ENV_PREFIX}}_WORKER_PORT';

const text = z.string().trim().optional();

const variables = z.object({
    {{ENV_PREFIX}}_WORKER_PORT: text
}).parse(process.env);

export const workerEnv = {
    port: Number(variables.{{ENV_PREFIX}}_WORKER_PORT || '{{WORKER_PORT}}')
};
