import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { ZodError } from 'zod';
import { readConfig, TOKEN_ENV } from '../src/config.js';
import { explain, ToolError } from '../src/errors.js';
import { makeLogger } from '../src/logger.js';
import { ROOT } from '../src/root.js';

const TOKEN = 'a-token-of-the-test-that-is-long-enough';

test('config: with nothing set it serves this computer only', () => {
    assert.deepEqual(readConfig({}), {
        host: '127.0.0.1',
        port: {{MCP_PORT}},
        token: undefined,
        allowedHosts: [],
        allowedOrigins: [],
        maxBodyBytes: 1024 * 1024,
        notesDir: path.join(ROOT, 'notes'),
        logLevel: 'info'
    });
    assert.deepEqual(
        readConfig({ {{ENV_PREFIX}}_MCP_TOKEN: '', {{ENV_PREFIX}}_MCP_PORT: '' }),
        readConfig({})
    );
});

test('config: lists are split, and an origin is a whole origin', () => {
    const config = readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_HOSTS: 'mcp.example.com, other.example.com',
        {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: 'https://app.example.com'
    });
    assert.deepEqual(
        config.allowedHosts, ['mcp.example.com', 'other.example.com']
    );
    assert.deepEqual(config.allowedOrigins, ['https://app.example.com']);
    assert.throws(() => readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: 'app.example.com'
    }), ZodError);
    assert.throws(() => readConfig({
        {{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS: '*'
    }), ZodError);
});

test('config: open to the network only with a long token', () => {
    const open = { {{ENV_PREFIX}}_MCP_HOST: '0.0.0.0' };
    assert.throws(
        () => readConfig(open),
        (err: unknown) => err instanceof ZodError
            && err.issues[0]?.path[0] === TOKEN_ENV
    );
    assert.throws(() => readConfig({ ...open, [TOKEN_ENV]: 'short' }), ZodError);
    assert.equal(readConfig({ ...open, [TOKEN_ENV]: TOKEN }).token, TOKEN);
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
