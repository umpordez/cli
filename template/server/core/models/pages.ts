import type { CountRow } from './rows.js';

export interface PaginatedResult<T> {
    rows: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface PageOptions {
    page?: number | undefined;
    limit?: number | undefined;
    search?: string | undefined;
}

export function pageOf(options: PageOptions) {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    return {
        page,
        limit,
        offset: (page - 1) * limit,
        search: options.search?.trim()
    };
}

export function totalOf(rows: CountRow[]): number {
    return parseInt(String(rows[0]?.count ?? 0), 10);
}

export function paginate<T>(
    rows: T[],
    total: number,
    { page, limit }: { page: number; limit: number }
): PaginatedResult<T> {
    return { rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}
