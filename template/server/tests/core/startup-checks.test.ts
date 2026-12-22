import { test } from 'node:test';
import assert from 'node:assert/strict';
import Context from '#core/context.js';
import { hasKnownPassword } from '#core/startup-checks.js';
import { deleteAfterTests, testEmail } from '#tests/helpers.js';

test('startup: a password everyone knows is found', async () => {
    const context = new Context();
    const weak = await context.user.create({
        email: testEmail(), password: 'admin123', name: 'Admin'
    });
    const strong = await context.user.create({
        email: testEmail(), password: 'kept-to-myself', name: 'Admin'
    });
    deleteAfterTests(weak.id);
    deleteAfterTests(strong.id);

    assert.equal(await hasKnownPassword(weak.email), true);
    assert.equal(await hasKnownPassword(strong.email), false);
    assert.equal(await hasKnownPassword(testEmail()), false);
});
