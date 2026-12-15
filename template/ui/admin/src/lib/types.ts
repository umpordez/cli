import type { Messages } from '@/i18n';

// Shapes the API returns, shared by hooks and pages.

/** Every role / status has a label in i18n/locales. */
export type Role = keyof Messages['roles'];
export type Status = keyof Messages['status'];

export interface Account {
    id: string;
    name: string;
    status: Status;
}

/** A paginated list. */
export interface Page<T> {
    rows: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}
