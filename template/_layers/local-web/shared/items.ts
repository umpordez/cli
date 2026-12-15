// What the server sends and the web app gets.

/** In the order they show. Each has a text under `status` in i18n. */
export const STATUSES = ['todo', 'doing', 'done'] as const;

export type Status = typeof STATUSES[number];

export interface ItemInput {
    name: string;
    status: Status;
    notes: string;
    /** "2026-12-31" */
    due_on: string | null;
}

export interface Item extends ItemInput {
    id: string;
    utc_created_on: string;
    utc_updated_on: string;
}

export interface ItemFilters {
    search?: string;
    status?: Status;
    page: number;
    limit: number;
}

export interface ItemPage {
    rows: Item[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    /** How many match the search in each status. */
    counts: Record<Status, number>;
}
