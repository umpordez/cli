import type { Knex } from 'knex';

/**
 * Tokens hashed at rest, and sessions that a password change ends.
 *
 * - refresh_tokens.token and password_reset_tokens.token held the raw
 *   token, so a leaked dump signed anyone in. They become `token_hash`,
 *   the sha256 hex of the token, and the server hashes what a client
 *   sends before looking it up. Existing rows are hashed in place:
 *   every signed-in app and every reset link already sent keeps
 *   working, and no raw token is left behind. sha256() is built into
 *   PostgreSQL 11+, and the tokens are ASCII hex, so it gives the same
 *   hash as Node.
 * - users.utc_sessions_revoked_on: JWTs issued before it are refused.
 *   Set when the password is reset or changed. NULL means "never".
 *
 * Down can't recover the raw tokens: it deletes the rows, so mobile
 * apps sign in again and pending reset links must be asked again.
 */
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
