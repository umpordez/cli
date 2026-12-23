import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ConfigError, parseConfig } from '#core/config.js';
import dirname from '#root/dirname.js';

const SECRET = 'a3f1'.repeat(16);
const production = {
    NODE_ENV: 'production',
    DB_NAME: 'app',
    JWT_TOKEN_SECRET: SECRET,
    EMAIL_PASSWORD: 'real',
    AWS_SECRET_ACCESS_KEY: 'real'
};

function problems(env: NodeJS.ProcessEnv): string {
    try {
        parseConfig(env);
    } catch (err) {
        assert.ok(err instanceof ConfigError);
        return err.message;
    }
    return '';
}

test('a complete production .env passes, with defaults', () => {
    const config = parseConfig(production);
    assert.equal(config.isProduction, true);
    assert.equal(config.trustProxy, 1);
    assert.equal(config.corsOrigins.length, 1);
    assert.deepEqual(config.warnings, []);
});

test('production refuses a missing, short or sample secret', () => {
    for (const secret of [undefined, '', 'short', `your-${SECRET}`]) {
        assert.match(
            problems({ ...production, JWT_TOKEN_SECRET: secret }),
            /JWT_TOKEN_SECRET/
        );
    }
});

test('development only needs the secret to exist', () => {
    const env = { DB_NAME: 'app', JWT_TOKEN_SECRET: 'dev' };
    assert.equal(parseConfig(env).isProduction, false);
    assert.match(problems({ DB_NAME: 'app' }), /JWT_TOKEN_SECRET is not set/);
});

test('every problem is listed at once', () => {
    const message = problems({ NODE_ENV: 'production', PORT: 'abc' });
    assert.match(message, /PORT/);
    assert.match(message, /DB_NAME is not set/);
    assert.match(message, /JWT_TOKEN_SECRET is not set/);
});

test('DOMAIN takes several origins and refuses what is not one', () => {
    const config = parseConfig({
        ...production,
        DOMAIN: 'https://app.x.com/, https://admin.x.com'
    });
    assert.deepEqual(
        config.corsOrigins,
        ['https://app.x.com', 'https://admin.x.com']
    );
    for (const DOMAIN of ['app.x.com', '*', 'https://x.com/path']) {
        assert.match(problems({ ...production, DOMAIN }), /DOMAIN/);
    }
});

test('production warns about optional pieces left as samples', () => {
    const { warnings } = parseConfig({
        ...production,
        EMAIL_PASSWORD: 'your-email-password',
        AWS_SECRET_ACCESS_KEY: undefined
    });
    assert.equal(warnings.length, 2);
    assert.match(warnings[0] ?? '', /EMAIL_PASSWORD/);
});

test('production refuses the secrets of .env.sample', () => {
    const sample = fs.readFileSync(path.join(dirname, '.env.sample'), 'utf8');
    const env = Object.fromEntries(
        [...sample.matchAll(/^([A-Z_0-9]+)=(.*)$/gm)]
            .map(([, name, value]) => [name, value])
    );
    assert.equal(env.JWT_TOKEN_SECRET, 'change-me');
    assert.doesNotMatch(sample, /^[A-Z_]*(SECRET|TOKEN)[A-Z_]*=[0-9a-f]{16,}/m);

    const message = problems({ ...env, NODE_ENV: 'production' });
    assert.match(message, /JWT_TOKEN_SECRET needs 32\+ characters/);
    assert.match(message, /DB_PASSWORD still has the sample value/);

    assert.equal(parseConfig(env).isProduction, false);
});
