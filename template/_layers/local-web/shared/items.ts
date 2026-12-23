export const STATUSES = ['todo', 'doing', 'done'] as const;

export type Status = typeof STATUSES[number];

export interface ItemInput {
    name: string;
    status: Status;
    notes: string;
    due_on: string | null;
}

export interface Item extends ItemInput {
    id: string;
    utc_created_on: string;
    utc_updated_on: string;
}

export type ItemChanges = {
    [K in keyof ItemInput]?: ItemInput[K] | undefined;
};

export interface ItemFilters {
    search?: string | undefined;
    status?: Status | undefined;
    page: number;
    limit: number;
}

export interface ItemPage {
    rows: Item[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    counts: Record<Status, number>;
}
