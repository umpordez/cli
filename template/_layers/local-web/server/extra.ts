import type { Router } from 'express';
import type { Knex } from 'knex';
import type { Check } from './console/checks.js';

export interface Opened {
    db: Knex;
    url: string | undefined;
}

export interface Asked {
    flags: Record<string, boolean>;
    values: Record<string, string | undefined>;
    explain(err: unknown): string | undefined;
}

export interface Extra {
    name: string;
    about: string;
    flags?: string[];
    values?: string[];
    help?(): string;
    looks?: boolean;
    run(opened: Opened, asked: Asked): Promise<void>;
    routes?(db: Knex): Router;
    blocked?(opened: Opened): Promise<string>;
    status?(db: Knex): Promise<{
        json: Record<string, unknown>;
        lines: string[];
    }>;
    check?(db: Knex | null): Promise<Check>;
}
