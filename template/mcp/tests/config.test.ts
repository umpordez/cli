import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { ZodError } from 'zod';
import { ISSUER_ENV, readConfig, TOKEN_ENV } from '../src/config.js';
import { explain, ToolError } from '../src/errors.js';
import { makeLogger } from '../src/logger.js';
import { PACKAGE, ROOT } from '../src/root.js';

const TOKEN = 'a-token-of-the-test-that-is-long-enough';

test('config: with nothing set it serves this computer only', () => {
    assert.deepEqual(readConfig({}), {
        host: '127.0.0.1',
        port: {{MCP_PORT}},
        access: {
            name: PACKAGE,
            hosts: ['localhost', '127.0.0.1', '[::1]'],
            origins: [],
            maxBodyBytes: 1024 * 1024,
            auth: undefined
        },
        notesDir: path.join(ROOT, 'notes'),
        logLevel: 'info'
    });
    assert.deepEqual(
        readConfig({ {{ENV_PREFIX}}_MCP_TOKEN: '', {{ENV_PREFIX}}_MCP_PORT: '' }),
        readConfig({})
    );
});

test('config: lists are split, and an origin is a whole origin', () => {
    const { access } = readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_HOSTS: 'mcp.example.com, other.example.com',
        {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: 'https://app.example.com',
        [TOKEN_ENV]: TOKEN
    });
    assert.deepEqual(
        access.hosts.slice(3), ['mcp.example.com', 'other.example.com']
    );
    assert.deepEqual(access.origins, ['https://app.example.com']);
    assert.throws(() => readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: 'app.example.com'
    }), ZodError);
    assert.throws(() => readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: '*'
    }), ZodError);
});

const OAUTH = {
    [ISSUER_ENV]: 'https://login.example.com',
    {{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE: 'https://mcp.example.com/mcp'
};

test('config: open to the network only with a long token, or OAuth', () => {
    const open = { {{ENV_PREFIX}}_MCP_HOST: '0.0.0.0' };
    assert.throws(
        () => readConfig(open),
        (err: unknown) => err instanceof ZodError
            && err.issues[0]?.path[0] === TOKEN_ENV
    );
    assert.throws(() => readConfig({ ...open, [TOKEN_ENV]: 'short' }), ZodError);
    assert.throws(() => readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_HOSTS: 'mcp.example.com'
    }), ZodError);
    assert.equal(
        readConfig({ ...open, [TOKEN_ENV]: TOKEN }).access.auth?.challenge,
        'Bearer'
    );
    assert.ok(readConfig({ ...open, ...OAUTH }).access.auth);
});

test('config: OAuth takes the issuer and the audience, and no token', () => {
    const { auth } = readConfig(OAUTH).access;
    assert.deepEqual(auth?.metadata, {
        resource: 'https://mcp.example.com/mcp',
        authorization_servers: ['https://login.example.com'],
        bearer_methods_supported: ['header']
    });
    assert.equal(
        auth?.challenge,
        'Bearer error="invalid_token", resource_metadata="https://'
        + 'mcp.example.com/.well-known/oauth-protected-resource/mcp"'
    );
    assert.throws(
        () => readConfig({ [ISSUER_ENV]: OAUTH[ISSUER_ENV] }),
        (err: unknown) => err instanceof ZodError
            && err.issues[0]?.path[0] === ISSUER_ENV
    );
    assert.throws(() => readConfig({ ...OAUTH, [TOKEN_ENV]: TOKEN }), ZodError);
    assert.throws(
        () => readConfig({ ...OAUTH, [ISSUER_ENV]: 'login.example.com' }),
        ZodError
    );
});

test('errors: one line a model can act on, and never what broke inside',
    () => {
        assert.equal(
            explain(new ToolError('notFound', 'There is no x', 'Call find')),
            'notFound: There is no x. Call find'
        );
        const inside = explain(new Error('ECONNREFUSED postgres://u:p@db'));
        assert.match(inside, /^internal: /);
        assert.doesNotMatch(inside, /postgres|ECONNREFUSED/);
    });

test('logger: writes where the errors go, without the secrets', () => {
    const lines: string[] = [];
    const log = makeLogger('info', line => lines.push(line));
    log.debug('quiet');
    log.info('started', {
        port: 1, token: TOKEN, nested: { Authorization: `Bearer ${TOKEN}` }
    });
    log.error('failed', new Error('broke'));

    assert.equal(lines.length, 2);
    assert.match(lines[0] ?? '', / info started \{"port":1,"token":"\[redacted\]"/);
    assert.doesNotMatch(lines.join(''), new RegExp(TOKEN));
    assert.match(lines[1] ?? '', / error failed Error: broke\n/);
});
