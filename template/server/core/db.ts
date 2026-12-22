import knex, { type Knex } from 'knex';
import knexConfig from './knexfile.js';

class Db {
    knex: Knex;

    constructor() {
        this.knex = knex(knexConfig);
    }
}

// One connection pool for the whole process: every model and every
// transaction uses it. A second `new Db()` is a second pool.
export const db = new Db();

export default Db;
