import Context from '#core/context.js';
import { db } from '#core/db.js';
import { createUser, PASSWORD, testEmail } from '#tests/helpers.js';

import assert from 'node:assert';
import test from 'node:test';

test('[Context] initialize', () => {
    const ctx = new Context();
    assert(ctx);
    assert(ctx.auth);
    assert(ctx.user);
    assert(ctx.account);
});

test('[Context] knexTransaction runs on the shared pool', async () => {
    const ctx = new Context();
    const user = await createUser();

    await ctx.knexTransaction(async () => {
        assert.notEqual(ctx.user.knex, db.knex);
        assert.equal(ctx.user.knex, ctx.auth.knex);
        await ctx.user.updateProfile(user.id, {
            name: 'Renamed',
            email: user.email
        });
    });

    // Back on the one pool of the process, not on a new one.
    assert.equal(ctx.user.knex, db.knex);
    assert.equal(ctx.auth.knex, db.knex);
    assert.equal((await ctx.user.findById(user.id)).name, 'Renamed');
});

test('[Context] knexTransaction saves nothing when it throws', async () => {
    const ctx = new Context();
    const email = testEmail();

    await assert.rejects(ctx.knexTransaction(async () => {
        await ctx.user.create({ email, password: PASSWORD, name: 'Gone' });
        throw new Error('stop');
    }), /stop/);

    assert.equal(ctx.user.knex, db.knex);
    assert.equal(await ctx.auth.hasPassword(email, PASSWORD), false);
});
