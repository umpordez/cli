import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        UPDATE refresh_tokens
            SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex');
        ALTER TABLE refresh_tokens RENAME COLUMN token TO token_hash;

        UPDATE password_reset_tokens
            SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex');
        ALTER TABLE password_reset_tokens
            RENAME COLUMN token TO token_hash;

        ALTER TABLE users
            ADD COLUMN utc_sessions_revoked_on TIMESTAMP WITH TIME ZONE;
    `);
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        ALTER TABLE users DROP COLUMN IF EXISTS utc_sessions_revoked_on;

        DELETE FROM password_reset_tokens;
        ALTER TABLE password_reset_tokens
            RENAME COLUMN token_hash TO token;

        DELETE FROM refresh_tokens;
        ALTER TABLE refresh_tokens RENAME COLUMN token_hash TO token;
    `);
}
