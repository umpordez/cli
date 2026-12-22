import type { Router } from 'express';
import type { Knex } from 'knex';
import type { Check } from './console/checks.js';

// A piece that `umpordez add` brings is a folder of server/, and this is
// all the command knows about it. The ones of this project are listed
// in extras.ts.

/** The database a command opened, and the address that led to it. */
export interface Opened {
    db: Knex;
    /** Without one it is the usual database: see connectionTo(). */
    url: string | undefined;
}

export interface Extra {
    /** Its command, `{{PROJECT_SLUG}} <name>`, and its routes. */
    name: string;
    /** What the help says about the command. */
    about: string;
    /** The command: it gets the database ready to use. */
    run(opened: Opened): Promise<void>;
    /** Mounted on `/api/<name>`. */
    routes(db: Knex): Router;
    /** Once the site is up. */
    start(opened: Opened): Promise<void>;
    /** Its part of `status`: what --json gets, and the same in lines. */
    status(db: Knex): Promise<{
        json: Record<string, unknown>;
        lines: string[];
    }>;
    /** Its line of `doctor`. `db` is null when it cannot be opened. */
    check(db: Knex | null): Promise<Check>;
}
