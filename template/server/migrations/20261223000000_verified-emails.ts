import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        ALTER TABLE users
            ADD COLUMN utc_email_verified_on TIMESTAMP WITH TIME ZONE;
        UPDATE users SET utc_email_verified_on = NOW()
            WHERE provider IS NOT NULL;

        ALTER TABLE password_reset_tokens
            ADD COLUMN purpose VARCHAR(16) NOT NULL DEFAULT 'reset';
    `);
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        DELETE FROM password_reset_tokens WHERE purpose <> 'reset';
        ALTER TABLE password_reset_tokens DROP COLUMN IF EXISTS purpose;
        ALTER TABLE users DROP COLUMN IF EXISTS utc_email_verified_on;
    `);
}
