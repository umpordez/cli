import { z } from 'zod';
// It reads .env first.
import '../env.js';

/** Where its port is set, for the messages that point to it. */
export const PORT_ENV = '{{ENV_PREFIX}}_WORKER_PORT';

const text = z.string().trim().optional();

const variables = z.object({
    {{ENV_PREFIX}}_WORKER_PORT: text
}).parse(process.env);

export const workerEnv = {
    port: Number(variables.{{ENV_PREFIX}}_WORKER_PORT || '{{WORKER_PORT}}')
};
