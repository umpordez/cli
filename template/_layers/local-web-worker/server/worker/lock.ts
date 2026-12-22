import type { Knex } from 'knex';
import pg from 'pg';
import { connectionTo } from '../db.js';

// What the lock is called: PostgreSQL turns it into a number.
const WORKING = '{{PROJECT_SLUG}}:worker';

/**
 * Only one worker per database, whatever its port: two would do the
 * same work twice. The place is kept while the connection is open, so
 * a worker that dies gives it back without anyone cleaning up.
 *
 * @returns null when another one has it
 */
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

/**
 * Which database this is, however its address was written: localhost
 * and 127.0.0.1 are the same one, and two servers both have a
 * "{{DB_NAME}}".
 */
export async function databaseId(db: Knex): Promise<string> {
    const { rows: [{ id }] } = await db.raw<{ rows: { id: string }[] }>(`
        SELECT system_identifier || '/' || current_database() AS id
        FROM pg_control_system()
    `);
    return id;
}
