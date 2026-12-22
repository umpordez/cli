import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ROOT } from './root.js';

// Every setting that does not live in the database, with its name in
// .env.sample. What the shell already has wins over the file.
const file = path.join(ROOT, '.env');
if (fs.existsSync(file)) {
    process.loadEnvFile(file);
}

// `NAME=` in the file is the same as not having it.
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
    // The second is the one other tools already look at.
    noUpdateCheck: !!(
        variables.{{ENV_PREFIX}}_NO_UPDATE_CHECK
        || variables.NO_UPDATE_NOTIFIER
        || variables.CI
    ),
    debug: !!variables.DEBUG
};
