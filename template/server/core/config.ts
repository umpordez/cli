import './env.js';
import { z } from 'zod';
import logger from './logger.js';
import { isPlaceholder } from './placeholder.js';

export interface Config {
    isProduction: boolean;
    port: number;
    siteApiPort: number;
    //: if mcpServer server
    mcpPort: number;
    mcpTunnelPort: number;
    //: end
    listenHost?: string | undefined;
    trustProxy: number;
    corsOrigins: string[];
    siteCorsOrigins: string[];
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

const SAMPLE_PASSWORDS = ['postgres', 'change-me'];

function isOrigin(value: string): boolean {
    return URL.canParse(value) && new URL(value).origin === value;
}

const port = z.coerce.number('must be a port number').int().min(1).max(65535);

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
        .refine(value => !isPlaceholder(value), {
            error: 'still has the sample value: openssl rand -hex 32'
        });
}

function schema(isProduction: boolean) {
    return z.object({
        PORT: port.default({{API_PORT}}),
        SITE_API_PORT: port.default({{SITE_API_PORT}}),
        //: if mcpServer server
        MCP_PORT: port.default({{MCP_PORT}}),
        MCP_TUNNEL_PORT: port.optional(),
        //: end
        LISTEN_HOST: z.string().optional(),
        TRUST_PROXY: z.coerce.number('must be a number of proxies')
            .int().min(0).default(1),
        DOMAIN: origins.default(['http://localhost:{{ADMIN_UI_PORT}}']),
        SITE_DOMAIN: origins.default(['http://localhost:{{SITE_PORT}}']),
        DB_NAME: z.string('is not set').min(1, 'is not set'),
        DB_PASSWORD: z.string().optional().refine(
            value => !isProduction || !SAMPLE_PASSWORDS.includes(value ?? ''),
            { error: 'still has the sample value' }
        ),
        JWT_TOKEN_SECRET: secret(isProduction)
    });
}

const OPTIONAL = {
    EMAIL_PASSWORD: 'emails (welcome, password reset) will not be sent',
    AWS_SECRET_ACCESS_KEY: 'uploads and file links will fail'
};

function productionWarnings(env: NodeJS.ProcessEnv): string[] {
    const warnings: string[] = [];
    for (const [name, effect] of Object.entries(OPTIONAL)) {
        if (isPlaceholder(env[name])) {
            warnings.push(`${name} is not set: ${effect}`);
        }
    }
    return warnings;
}

export function parseConfig(env: NodeJS.ProcessEnv = process.env): Config {
    const isProduction = env.NODE_ENV === 'production';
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
        //: if mcpServer server
        mcpPort: data.MCP_PORT,
        mcpTunnelPort: data.MCP_TUNNEL_PORT ?? data.MCP_PORT + 1,
        //: end
        listenHost: data.LISTEN_HOST,
        trustProxy: data.TRUST_PROXY,
        corsOrigins: data.DOMAIN,
        siteCorsOrigins: data.SITE_DOMAIN,
        warnings: isProduction ? productionWarnings(env) : []
    };
}

let loaded: Config | undefined;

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
