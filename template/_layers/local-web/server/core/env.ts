import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import dirname from '#root/dirname.js';

const file = path.join(dirname, '.env');
if (fs.existsSync(file)) {
    process.loadEnvFile(file);
}

const text = z.string().trim().optional();

const variables = z.object({
    {{ENV_PREFIX}}_DATABASE_URL: text,
    {{ENV_PREFIX}}_PORT: text,
    {{ENV_PREFIX}}_NO_UPDATE_CHECK: text,
    NO_UPDATE_NOTIFIER: text,
    CI: text,
    DEBUG: text
}).parse(process.env);

export const env = {
    database: variables.{{ENV_PREFIX}}_DATABASE_URL
        || undefined,
    port: variables.{{ENV_PREFIX}}_PORT || '{{WEB_PORT}}',
    noUpdateCheck: !!(
        variables.{{ENV_PREFIX}}_NO_UPDATE_CHECK
        || variables.NO_UPDATE_NOTIFIER
        || variables.CI
    ),
    debug: !!variables.DEBUG
};
