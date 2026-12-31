import { after } from 'node:test';
import crypto from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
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

export async function signUp(app: Express): Promise<Person> {
    const { body } = await request(app).post('/api/signup')
        .send({ email: testEmail(), password: PASSWORD, name: 'Ana' });
    deleteAfterTests(body.user.id);
    return {
        id: body.user.id,
        email: body.user.email,
        accountId: body.account.id,
        auth: ['Authorization', `Bearer ${body.token}`]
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
