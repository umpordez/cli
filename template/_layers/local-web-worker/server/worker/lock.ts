import type { Knex } from 'knex';
import pg from 'pg';
import { connectionTo } from '../db.js';

const WORKING = '{{PROJECT_SLUG}}:worker';

export async function takePlace(
    url: string | undefined, onLost: (err: Error) => void
): Promise<pg.Client | null> {
    const client = new pg.Client(connectionTo(url));
    client.on('error', onLost);
    await client.connect();
    const { rows: [{ isMine }] } = await client.query<{ isMine: boolean }>(
        'SELECT pg_try_advisory_lock(hashtext($1)) AS "isMine"', [WORKING]
    );
    if (!isMine) {
        await client.end();
        return null;
    }
    return client;
}

export async function databaseId(db: Knex): Promise<string> {
    const { rows: [{ id }] } = await db.raw<{ rows: { id: string }[] }>(`
        SELECT system_identifier || '/' || current_database() AS id
        FROM pg_control_system()
    `);
    return id;
}
