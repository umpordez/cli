import type { Knex } from 'knex';
import pg from 'pg';
import { connectionTo, one } from '#core/db.js';

const WORKER_LOCK = '{{PROJECT_SLUG}}:worker';

export async function lockWorker(
    url: string | undefined, onLost: (err: Error) => void
): Promise<pg.Client | null> {
    const client = new pg.Client(connectionTo(url));
    client.on('error', onLost);
    await client.connect();
    const { rows } = await client.query<{ isMine: boolean }>(
        'SELECT pg_try_advisory_lock(hashtext($1)) AS "isMine"', [WORKER_LOCK]
    );
    if (!one(rows).isMine) {
        await client.end();
        return null;
    }
    return client;
}

export async function databaseId(db: Knex): Promise<string> {
    const { rows } = await db.raw<{ rows: { id: string }[] }>(`
        SELECT system_identifier || '/' || current_database() AS id
        FROM pg_control_system()
    `);
    return one(rows).id;
}
