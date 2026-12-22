import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        CREATE TABLE one_time_codes (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            code_hash VARCHAR(64) NOT NULL UNIQUE,
            purpose VARCHAR(32) NOT NULL,
            user_id UUID REFERENCES users(id) ON DELETE CASCADE,
            challenge VARCHAR(128),
            expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
            utc_created_on TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
            utc_updated_on TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );

        CREATE INDEX idx_one_time_codes_expires
            ON one_time_codes(expires_at);
    `);
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        DROP TABLE IF EXISTS one_time_codes;
    `);
}
