import './env.js';
import path from 'node:path';
import dirname from '#root/dirname.js';

const config = {
    client: 'pg',
    connection: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME,
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres'
    },
    migrations: {
        directory: path.resolve(dirname, 'migrations'),
        extension: 'ts'
    },
    pool: {
        min: 2,
        max: 10
    },
    // With the database down, fail in seconds instead of knex's minute.
    acquireConnectionTimeout: 10000
};

export default config;
