/**
 * Reads and checks the environment once, at boot. A server with a
 * missing secret or a broken CORS list should not start: it says
 * what is wrong and exits.
 */
import './env.js';
import { z } from 'zod';
import logger from './logger.js';

export interface Config {
    isProduction: boolean;
    port: number;
    siteApiPort: number;
    /** Proxies in front of the server (nginx = 1), for `req.ip`. */
    trustProxy: number;
    /** Origins allowed to call the main API from a browser: DOMAIN. */
    corsOrigins: string[];
    /** Same, for the public API: SITE_DOMAIN. */
    siteCorsOrigins: string[];
    /** Not fatal, but worth reading in the log. */
    warnings: string[];
}

export class ConfigError extends Error {
    problems: string[];

    constructor(problems: string[]) {
        super(
            'Invalid configuration in server/.env:\n'
            + problems.map(problem => `  - ${problem}`).join('\n')
        );
        this.name = 'ConfigError';
        this.problems = problems;
    }
}

// Values of .env.sample that were never replaced.
const PLACEHOLDER = /change-?me|your-|example|placeholder|\{\{/i;

function isOrigin(value: string): boolean {
    return URL.canParse(value) && new URL(value).origin === value;
}

const port = z.coerce.number('must be a port number').int().min(1).max(65535);

// "https://app.x.com, https://x.com" → ['https://app.x.com', …]
const origins = z.string()
    .transform(value => value.split(',')
        .map(origin => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean))
    .pipe(z.array(z.string().refine(isOrigin, {
        error: 'must be origins like https://app.example.com, '
            + 'separated by commas'
    })).min(1, 'must have at least one origin'));

function secret(isProduction: boolean) {
    const set = z.string('is not set').min(1, 'is not set');
    if (!isProduction) {
        return set;
    }
    return set
        .min(32, 'needs 32+ characters: openssl rand -hex 32')
        .refine(value => !PLACEHOLDER.test(value), {
            error: 'still has the sample value: openssl rand -hex 32'
        });
}

function schema(isProduction: boolean) {
    return z.object({
        PORT: port.default({{API_PORT}}),
        SITE_API_PORT: port.default({{SITE_API_PORT}}),
        TRUST_PROXY: z.coerce.number('must be a number of proxies')
            .int().min(0).default(1),
        DOMAIN: origins.default(['http://localhost:{{ADMIN_UI_PORT}}']),
        SITE_DOMAIN: origins.default(['http://localhost:{{SITE_PORT}}']),
        DB_NAME: z.string('is not set').min(1, 'is not set'),
        JWT_TOKEN_SECRET: secret(isProduction)
    });
}

// Optional pieces: the server runs without them, a feature doesn't.
const OPTIONAL = {
    EMAIL_PASSWORD: 'emails (welcome, password reset) will not be sent',
    AWS_SECRET_ACCESS_KEY: 'uploads and file links will fail'
};

function productionWarnings(env: NodeJS.ProcessEnv): string[] {
    const warnings: string[] = [];
    for (const [name, effect] of Object.entries(OPTIONAL)) {
        const value = env[name];
        if (!value || PLACEHOLDER.test(value)) {
            warnings.push(`${name} is not set: ${effect}`);
        }
    }
    return warnings;
}

/** Throws a ConfigError that lists everything wrong with `env`. */
export function parseConfig(env: NodeJS.ProcessEnv = process.env): Config {
    const isProduction = env.NODE_ENV === 'production';
    // An empty "NAME=" line means "not set", like a missing one.
    const filled = Object.fromEntries(
        Object.entries(env).filter(([, value]) => value !== '')
    );
    const result = schema(isProduction).safeParse(filled);

    if (!result.success) {
        throw new ConfigError(result.error.issues.map(
            issue => `${String(issue.path[0])} ${issue.message}`
        ));
    }

    const { data } = result;
    return {
        isProduction,
        port: data.PORT,
        siteApiPort: data.SITE_API_PORT,
        trustProxy: data.TRUST_PROXY,
        corsOrigins: data.DOMAIN,
        siteCorsOrigins: data.SITE_DOMAIN,
        warnings: isProduction ? productionWarnings(env) : []
    };
}

let loaded: Config | undefined;

/** The checked configuration. Ends the process when it is invalid. */
export function loadConfig(): Config {
    if (loaded) {
        return loaded;
    }
    try {
        loaded = parseConfig();
    } catch (err) {
        if (!(err instanceof ConfigError)) {
            throw err;
        }
        logger.error(err.message);
        process.exit(1);
    }
    return loaded;
}
