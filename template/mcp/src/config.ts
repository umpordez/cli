import path from 'node:path';
import { z } from 'zod';
import { oauthAuth, tokenAuth } from './auth.js';
import { LOOPBACK, type Access } from './http.js';
import { LEVELS, type Level } from './logger.js';
import { PACKAGE, ROOT } from './root.js';

export interface Config {
    host: string;
    port: number;
    access: Access;
    notesDir: string;
    logLevel: Level;
}

export const PORT_ENV = '{{ENV_PREFIX}}_MCP_PORT';
export const TOKEN_ENV = '{{ENV_PREFIX}}_MCP_TOKEN';
export const ISSUER_ENV = '{{ENV_PREFIX}}_MCP_OAUTH_ISSUER';

const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1'];

const list = z.string().default('').transform(
    value => value.split(',').map(item => item.trim()).filter(Boolean)
);

const isOrigin = (value: string): boolean =>
    URL.parse(value)?.origin === value;

const address = z.url({ protocol: /^https?$/ }).optional();

const variables = z.object({
    {{ENV_PREFIX}}_MCP_HOST: z.string().trim().default('127.0.0.1'),
    {{ENV_PREFIX}}_MCP_PORT: z.coerce.number().int().min(0).max(65535)
        .default({{MCP_PORT}}),
    {{ENV_PREFIX}}_MCP_TOKEN: z.string()
        .min(32, 'needs 32 characters or more: openssl rand -hex 32')
        .optional(),
    {{ENV_PREFIX}}_MCP_OAUTH_ISSUER: address,
    {{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE: address,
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
    given => !given.{{ENV_PREFIX}}_MCP_OAUTH_ISSUER
        === !given.{{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE,
    {
        path: [ISSUER_ENV],
        message: 'goes with {{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE: set both'
    }
).refine(
    given => !given.{{ENV_PREFIX}}_MCP_OAUTH_ISSUER
        || !given.{{ENV_PREFIX}}_MCP_TOKEN,
    {
        path: [TOKEN_ENV],
        message: 'is one way in and OAuth is another: set one of them'
    }
).refine(
    given => !!given.{{ENV_PREFIX}}_MCP_TOKEN
        || !!given.{{ENV_PREFIX}}_MCP_OAUTH_ISSUER
        || (LOOPBACK_HOSTS.includes(given.{{ENV_PREFIX}}_MCP_HOST)
            && given.{{ENV_PREFIX}}_MCP_ALLOWED_HOSTS.length === 0),
    {
        path: [TOKEN_ENV],
        message: 'is required, or OAuth, to serve more than this computer'
    }
);

export function readConfig(env: NodeJS.ProcessEnv): Config {
    const set = Object.fromEntries(
        Object.entries(env).filter(([, value]) => value !== '')
    );
    const given = variables.parse(set);
    const token = given.{{ENV_PREFIX}}_MCP_TOKEN;
    const issuer = given.{{ENV_PREFIX}}_MCP_OAUTH_ISSUER;
    const audience = given.{{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE;
    return {
        host: given.{{ENV_PREFIX}}_MCP_HOST,
        port: given.{{ENV_PREFIX}}_MCP_PORT,
        access: {
            name: PACKAGE,
            hosts: [...LOOPBACK, ...given.{{ENV_PREFIX}}_MCP_ALLOWED_HOSTS],
            origins: given.{{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS,
            maxBodyBytes: given.{{ENV_PREFIX}}_MCP_MAX_BODY_KB * 1024,
            auth: token
                ? tokenAuth(token)
                : issuer && audience
                    ? oauthAuth({ issuer, audience })
                    : undefined
        },
        notesDir: path.resolve(
            ROOT, given.{{ENV_PREFIX}}_MCP_NOTES_DIR ?? 'notes'
        ),
        logLevel: given.{{ENV_PREFIX}}_MCP_LOG_LEVEL
    };
}
