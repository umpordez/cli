import type { Knex } from 'knex';
import bcrypt from 'bcrypt';

export async function up(knex: Knex): Promise<void> {
    const passwordHash = await bcrypt.hash('{{ADMIN_PASSWORD}}', 10);

    const [user] = await knex('users')
        .insert({
            email: '{{ADMIN_EMAIL}}',
            password_hash: passwordHash,
            name: 'Admin',
            role: 'admin'
        })
        .returning('*');

    const [account] = await knex('accounts')
        .insert({
            name: 'Admin Account',
            status: 'active',
            settings: JSON.stringify({})
        })
        .returning('*');

    await knex('user_in_accounts').insert({
        user_id: user.id,
        account_id: account.id,
        role: 'owner'
    });
}

export async function down(knex: Knex): Promise<void> {
    const user = await knex('users')
        .where({ email: '{{ADMIN_EMAIL}}' })
        .first();

    if (user) {
        await knex('user_in_accounts').where({ user_id: user.id }).del();
        await knex('users').where({ id: user.id }).del();
    }

    await knex('accounts').where({ name: 'Admin Account' }).del();
}
