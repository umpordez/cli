import assert from 'node:assert/strict';
import http from 'node:http';
import { test, type TestContext } from 'node:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { readConfig } from '#apps/mcp/config.js';
import { listen, makeHttpServer } from '#apps/mcp/runtime/http.js';
import { defineMcp } from '#apps/mcp/registry.js';
import { makeServer } from '#apps/mcp/runtime/server.js';

const AUDIENCE = 'https://mcp.example.com/mcp';
const KEY_ID = 'key-of-the-test';

const hello = JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: {
        protocolVersion: '2025-06-18', capabilities: {},
        clientInfo: { name: 'test', version: '1' }
    }
});

interface Claims {
    issuer?: string;
    audience?: string;
    expires?: string | false;
    key?: CryptoKey;
}

function closing(t: TestContext, server: http.Server): void {
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
}

async function issuing(t: TestContext): Promise<{
    issuer: string;
    sign(claims?: Claims): Promise<string>;
}> {
    const { publicKey, privateKey } = await generateKeyPair('ES256');
    const jwk = { ...await exportJWK(publicKey), kid: KEY_ID, alg: 'ES256' };
    const server = http.createServer((req, res) => {
        const issuer = `http://${req.headers.host}`;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(req.url === '/jwks'
            ? { keys: [jwk] }
            : {
                issuer,
                authorization_endpoint: `${issuer}/authorize`,
                token_endpoint: `${issuer}/token`,
                jwks_uri: `${issuer}/jwks`,
                response_types_supported: ['code']
            }));
    });
    closing(t, server);
    const issuer = `http://127.0.0.1:${await listen(server, '127.0.0.1', 0)}`;
    return {
        issuer,
        sign: ({
            issuer: from = issuer, audience = AUDIENCE, expires = '5m',
            key = privateKey
        } = {}) => {
            const token = new SignJWT({ scope: 'mcp' })
                .setProtectedHeader({ alg: 'ES256', kid: KEY_ID })
                .setIssuer(from)
                .setAudience(audience)
                .setSubject('someone');
            return (expires ? token.setExpirationTime(expires) : token)
                .sign(key);
        }
    };
}

async function serving(
    t: TestContext, issuer: string
): Promise<(path: string, token?: string) => Promise<Response>> {
    t.mock.method(console, 'warn', () => {});
    const config = readConfig({
        {{ENV_PREFIX}}_MCP_OAUTH_ISSUER: issuer,
        {{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE: AUDIENCE
    });
    const definition = defineMcp(config);
    const server = makeHttpServer(() => makeServer(definition), config.access);
    closing(t, server);
    const port = await listen(server, '127.0.0.1', 0);
    return (path, token) => fetch(`http://127.0.0.1:${port}${path}`, {
        method: path === '/mcp' ? 'POST' : 'GET',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            ...(token && { Authorization: `Bearer ${token}` })
        },
        ...path === '/mcp' && { body: hello }
    });
}

test('oauth: a token of the issuer, for this server, gets in', async t => {
    const { issuer, sign } = await issuing(t);
    const ask = await serving(t, issuer);

    assert.equal((await ask('/mcp', await sign())).status, 200);
    assert.equal((await ask('/mcp', await sign())).status, 200);
});

test('oauth: no token, or one that is not for here, is told where to ask',
    async t => {
        const { issuer, sign } = await issuing(t);
        const ask = await serving(t, issuer);
        const other = await generateKeyPair('ES256');

        const none = await ask('/mcp');
        assert.equal(none.status, 401);
        assert.equal(
            none.headers.get('www-authenticate'),
            'Bearer error="invalid_token", resource_metadata="https://'
            + 'mcp.example.com/.well-known/oauth-protected-resource/mcp"'
        );

        for (const [why, token] of Object.entries({
            'another audience': await sign({
                audience: 'https://other.example.com/mcp'
            }),
            'another issuer': await sign({
                issuer: 'https://evil.example.com'
            }),
            expired: await sign({ expires: '-1m' }),
            'no expiry': await sign({ expires: false }),
            'another key': await sign({ key: other.privateKey }),
            'not a token': 'a-token-that-is-not-a-jwt'
        })) {
            assert.equal((await ask('/mcp', token)).status, 401, why);
        }
    });

test('oauth: the metadata says which server gives the tokens', async t => {
    const { issuer } = await issuing(t);
    const ask = await serving(t, issuer);
    const expected = {
        resource: AUDIENCE,
        authorization_servers: [issuer],
        bearer_methods_supported: ['header']
    };

    for (const path of [
        '/.well-known/oauth-protected-resource',
        '/.well-known/oauth-protected-resource/mcp'
    ]) {
        const metadata = await ask(path);
        assert.equal(metadata.status, 200, path);
        assert.deepEqual(await metadata.json(), expected, path);
    }
    assert.equal((await ask('/health')).status, 200);
});
