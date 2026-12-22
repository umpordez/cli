import path from 'node:path';
import { z } from 'zod';
import { LEVELS, type Level } from './logger.js';
import { ROOT } from './root.js';

export interface Config {
    host: string;
    port: number;
    token?: string;
    allowedHosts: string[];
    allowedOrigins: string[];
    maxBodyBytes: number;
    notesDir: string;
    logLevel: Level;
}

export const TOKEN_ENV = '{{ENV_PREFIX}}_MCP_TOKEN';

const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1'];

const list = z.string().default('').transform(
    value => value.split(',').map(item => item.trim()).filter(Boolean)
);

const isOrigin = (value: string): boolean =>
    URL.parse(value)?.origin === value;

const variables = z.object({
    {{ENV_PREFIX}}_MCP_HOST: z.string().trim().default('127.0.0.1'),
    {{ENV_PREFIX}}_MCP_PORT: z.coerce.number().int().min(0).max(65535)
        .default({{MCP_PORT}}),
    {{ENV_PREFIX}}_MCP_TOKEN: z.string()
        .min(32, 'needs 32 characters or more: openssl rand -hex 32')
        .optional(),
    {{ENV_PREFIX}}_MCP_ALLOWED_HOSTS: list,
    {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: list.refine(
        origins => origins.every(isOrigin),
        'each one is an origin like https://app.example.com'
    ),
    {{ENV_PREFIX}}_MCP_MAX_BODY_KB: z.coerce.number().int().min(1).max(16384)
        .default(1024),
    {{ENV_PREFIX}}_MCP_NOTES_DIR: z.string().trim().optional(),
    {{ENV_PREFIX}}_MCP_LOG_LEVEL: z.enum(LEVELS).default('info')
}).refine(
    given => LOOPBACK_HOSTS.includes(given.{{ENV_PREFIX}}_MCP_HOST)
        || !!given.{{ENV_PREFIX}}_MCP_TOKEN,
    {
        path: [TOKEN_ENV],
        message: 'is required when the host is not this computer'
    }
);

export function readConfig(env: NodeJS.ProcessEnv): Config {
    const set = Object.fromEntries(
        Object.entries(env).filter(([, value]) => value !== '')
    );
    const given = variables.parse(set);
    return {
        host: given.{{ENV_PREFIX}}_MCP_HOST,
        port: given.{{ENV_PREFIX}}_MCP_PORT,
        token: given.{{ENV_PREFIX}}_MCP_TOKEN,
        allowedHosts: given.{{ENV_PREFIX}}_MCP_ALLOWED_HOSTS,
        allowedOrigins: given.{{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS,
        maxBodyBytes: given.{{ENV_PREFIX}}_MCP_MAX_BODY_KB * 1024,
        notesDir: path.resolve(
            ROOT, given.{{ENV_PREFIX}}_MCP_NOTES_DIR ?? 'notes'
        ),
        logLevel: given.{{ENV_PREFIX}}_MCP_LOG_LEVEL
    };
}
