import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        CREATE TABLE mcp_tokens (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash VARCHAR(64) NOT NULL UNIQUE,
            name VARCHAR(255) NOT NULL,
            can_write BOOLEAN NOT NULL DEFAULT FALSE,
            expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
            utc_last_used_on TIMESTAMP WITH TIME ZONE,
            utc_created_on TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            utc_updated_on TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );

        CREATE INDEX idx_mcp_tokens_user ON mcp_tokens(user_id);
    `);
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        DROP TABLE IF EXISTS mcp_tokens;
    `);
}
