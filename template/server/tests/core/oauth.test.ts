import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    signingKey,
    verifyAppleIdToken,
    verifyGoogleIdToken,
    type FetchJson
} from '#core/oauth.js';

const key = (kid: string) => ({ kid, kty: 'RSA', n: 'abc', e: 'AQAB' });

function keyServer(answers: unknown[]): { read: FetchJson; calls: number } {
    const server = {
        calls: 0,
        read: async () => {
            const answer = answers[Math.min(server.calls, answers.length - 1)];
            server.calls++;
            if (answer instanceof Error) {
                throw answer;
            }
            return answer;
        }
    };
    return server;
}

test('[oauth] a malformed token is refused before any request', async () => {
    await assert.rejects(verifyAppleIdToken('not.a.token', 'com.app.bundle'));
    await assert.rejects(verifyGoogleIdToken('not.a.token', 'web.client.id'));
    await assert.rejects(verifyGoogleIdToken('a.b', 'web.client.id'));
});

test('[oauth] keys are cached, and read again once for a new kid', async () => {
    const url = 'https://keys.test/rotation';
    const server = keyServer([
        { keys: [key('old')] },
        { keys: [key('old'), key('new')] }
    ]);

    assert.equal((await signingKey(url, 'old', server.read)).kid, 'old');
    assert.equal((await signingKey(url, 'old', server.read)).kid, 'old');
    assert.equal(server.calls, 1);

    assert.equal((await signingKey(url, 'new', server.read)).kid, 'new');
    assert.equal(server.calls, 2);

    await assert.rejects(
        signingKey(url, 'unknown', server.read), /Signing key not found/
    );
    assert.equal(server.calls, 3);
});

test('[oauth] a failed or strange answer is never cached', async () => {
    const url = 'https://keys.test/failing';
    const server = keyServer([
        new Error('timeout'),
        { error: 'unavailable' },
        { keys: [] },
        { keys: [key('good')] }
    ]);

    await assert.rejects(signingKey(url, 'good', server.read), /timeout/);
    await assert.rejects(signingKey(url, 'good', server.read));
    await assert.rejects(signingKey(url, 'good', server.read));
    assert.equal((await signingKey(url, 'good', server.read)).kid, 'good');
    assert.equal(server.calls, 4);
});
