import type { Router } from 'express';
import type { Knex } from 'knex';
import type { Check } from '#console/checks.js';

export interface Connected {
    db: Knex;
    url: string | undefined;
}

export interface PieceOptions {
    flags: Record<string, boolean>;
    values: Record<string, string | undefined>;
    explain(err: unknown): string | null;
}

export interface Piece {
    name: string;
    about: string;
    flags?: string[];
    values?: string[];
    help?(): string;
    skipsSetup?: boolean;
    run(connected: Connected, options: PieceOptions): Promise<void>;
    routes?(db: Knex): Router;
    blocked?(connected: Connected): Promise<string>;
    status?(db: Knex): Promise<{
        json: Record<string, unknown>;
        lines: string[];
    }>;
    check?(db: Knex | null): Promise<Check>;
}
