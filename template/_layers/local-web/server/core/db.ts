import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import dirname from '#core/dirname.js';

const MIGRATIONS = path.join(dirname, 'migrations');
const MIGRATION_LOCK = '{{PROJECT_SLUG}}:migrations';

pg.types.setTypeParser(pg.types.builtins.DATE, value => value);

const migrationFiles = (): string[] =>
    fs.readdirSync(MIGRATIONS).filter(file => file.endsWith('.sql')).sort();

const migrationSource: Knex.MigrationSource<string> = {
    getMigrations: async () => migrationFiles(),
    getMigrationName: file => file,
    getMigration: async file => ({
        up: db => db.raw(
            fs.readFileSync(path.join(MIGRATIONS, file), 'utf8')
        ),
        down: () => {
            throw new Error('Migrations only go forward');
        }
    })
};

export function one<T>(rows: T[]): T {
    const [row] = rows;
    if (row === undefined) {
        throw new Error('The database answered no row where one is certain');
    }
    return row;
}

export function connectionTo(
    url: string | undefined, database?: string
): { database: string } | { connectionString: string } {
    if (!url) {
        return { database: database ?? '{{DB_NAME}}' };
    }
    const target = new URL(url);
    if (database) {
        target.pathname = database;
    }
    return { connectionString: target.href };
}

function codeOf(err: unknown): string {
    return (err as { code?: string }).code ?? '';
}

async function createDatabase(url: string | undefined, name: string) {
    const admin = new pg.Client(connectionTo(url, 'postgres'));
    await admin.connect();
    try {
        await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
    } catch (err) {
        if (!['42P04', '23505'].includes(codeOf(err))) {
            throw err;
        }
    } finally {
        await admin.end();
    }
    console.log(`Created the database "${name}"`);
}

async function createIfMissing(url?: string): Promise<void> {
    const client = new pg.Client(connectionTo(url));
    try {
        await client.connect();
    } catch (err) {
        if (codeOf(err) !== '3D000') {
            throw err;
        }
        await createDatabase(url, client.database ?? '');
        return;
    }
    await client.end();
}

export async function isUpToDate(db: Knex): Promise<boolean> {
    const ran = await db<{ name: string }>('knex_migrations').pluck('name');
    return migrationFiles().every(file => ran.includes(file));
}

export async function openDatabase(url?: string): Promise<Knex> {
    await createIfMissing(url);
    const db = knex({ client: 'pg', connection: connectionTo(url) });
    const lock = new pg.Client(connectionTo(url));
    try {
        await lock.connect();
        await lock.query(
            'SELECT pg_advisory_lock(hashtext($1))', [MIGRATION_LOCK]
        );
        await db.migrate.latest({ migrationSource });
    } catch (err) {
        await db.destroy();
        throw err;
    } finally {
        await lock.end();
    }
    return db;
}
