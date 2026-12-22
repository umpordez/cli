import { verifyAppleIdToken, verifyGoogleIdToken } from '#core/oauth.js';

import assert from 'node:assert';
import test from 'node:test';

test('[oauth] verifyAppleIdToken rejects malformed token', async () => {
    await assert.rejects(
        () => verifyAppleIdToken('not.a.token', 'com.app.bundle')
    );
});

test('[oauth] verifyGoogleIdToken rejects malformed token', async () => {
    await assert.rejects(
        () => verifyGoogleIdToken('not.a.token', 'web.client.id')
    );
});
