/**
 * For tests that touch the database (the one in .env, migrated).
 * Importing this file is enough to clean up: users made here are
 * deleted at the end, and the pool is closed so the process can exit.
 */
import { after } from 'node:test';
import crypto from 'node:crypto';
import Context from '#core/context.js';
import { db } from '#core/db.js';

export const PASSWORD = 'test-password';

const userIds: string[] = [];

export function testEmail(): string {
    return `test-${crypto.randomUUID()}@test.local`;
}

/** Deletes the user, and the accounts it is in, after the tests. */
export function deleteAfterTests(userId: string): void {
    userIds.push(userId);
}

export async function createUser(
    role: 'user' | 'admin' = 'user'
): Promise<{ id: string; email: string }> {
    const user = await new Context().user.create({
        email: testEmail(),
        password: PASSWORD,
        name: 'Test',
        role
    });
    deleteAfterTests(user.id);
    return user;
}

after(async () => {
    const { knex } = db;
    const accountIds = await knex('user_in_accounts')
        .whereIn('user_id', userIds)
        .pluck('account_id');

    await knex('user_in_accounts').whereIn('user_id', userIds).del();
    await knex('accounts').whereIn('id', accountIds).del();
    await knex('password_reset_tokens').whereIn('user_id', userIds).del();
    await knex('users').whereIn('id', userIds).del();
    await knex.destroy();
});
