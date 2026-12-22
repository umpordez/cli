import type { Messages } from '@/i18n';

export type Role = keyof Messages['roles'];
export type Status = keyof Messages['status'];

export interface Account {
    id: string;
    name: string;
    status: Status;
}

export interface Page<T> {
    rows: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}
