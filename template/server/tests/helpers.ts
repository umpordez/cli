import { after } from 'node:test';
import crypto from 'node:crypto';
import Context from '#core/context.js';
import { db } from '#core/db.js';

export const PASSWORD = 'test-password';

const userIds: string[] = [];

export function testEmail(): string {
    return `test-${crypto.randomUUID()}@test.local`;
}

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

export interface Person {
    id: string;
    email: string;
    accountId: string;
    auth: [string, string];
}

export async function newPerson(
    role: 'user' | 'admin' = 'user'
): Promise<Person> {
    const { id, email } = await createUser(role);
    const { account_id: accountId } = await db.knex('user_in_accounts')
        .where({ user_id: id }).first();
    const token = new Context().auth.generateToken(id);
    return {
        id, email, accountId, auth: ['Authorization', `Bearer ${token}`]
    };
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
