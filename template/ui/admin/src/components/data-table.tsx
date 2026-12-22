import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search, SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { PagedSearch } from '@/hooks/use-paged-search';
import type { Page } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface Column<T> {
    header: string;
    cell: (row: T) => ReactNode;
    className?: string;
}

/**
 * Searchable, paginated table:
 *
 *   const paging = usePagedSearch();
 *   const { data, error, refetch } = useThings(paging.filters);
 *   <DataTable paging={paging} data={data} error={error}
 *       onRetry={refetch} columns={[...]} ... />
 *
 * It draws its own loading, empty, "nothing matches" and error states.
 * A column that doesn't fit a phone hides there: `hidden sm:table-cell`.
 */
export function DataTable<T extends { id: string }>({
    paging, data, error, onRetry, columns, count, searchPlaceholder, empty
}: {
    paging: PagedSearch;
    /** undefined while the first page loads. */
    data: Page<T> | undefined;
    /** What the query threw, if it failed. */
    error?: unknown;
    onRetry?: () => void;
    columns: Column<T>[];
    /** "12 users", next to the page buttons. */
    count: string;
    searchPlaceholder: string;
    /** Said when there is nothing to list yet. */
    empty: ReactNode;
}) {
    const { t } = useTranslation();
    const { search, setSearch, filters, setPage } = paging;
    // With rows on screen, a failed refresh is not worth hiding them.
    const failed = !!error && !data;

    return (
        <div className="space-y-6">
            <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={searchPlaceholder}
                className="sm:max-w-sm"
            />

            {/* Too wide for the screen: the table scrolls, not the page. */}
            <div className="border rounded-lg overflow-x-auto">
                <table className="w-full text-sm" aria-busy={!data && !failed}>
                    <thead>
                        <tr className="border-b bg-muted/50">
                            {columns.map(({ header, className }) => (
                                <th
                                    key={header}
                                    scope="col"
                                    className={cn(
                                        'text-left p-3 font-medium whitespace-nowrap',
                                        className
                                    )}
                                >
                                    {header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {data?.rows.map(row => (
                            <tr
                                key={row.id}
                                className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                            >
                                {columns.map(({ header, className, cell }) => (
                                    <td key={header} className={cn('p-3', className)}>
                                        {cell(row)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                        {!data && !failed && LOADING_ROWS.map(row => (
                            <tr key={row} className="border-b last:border-0">
                                <td colSpan={columns.length} className="p-3">
                                    <Skeleton className="h-6" />
                                </td>
                            </tr>
                        ))}
                        {(failed || data?.rows.length === 0) && (
                            <tr>
                                <td colSpan={columns.length}>
                                    {failed ? (
                                        <ErrorState bare error={error} onRetry={onRetry} />
                                    ) : filters.search ? (
                                        <EmptyState
                                            bare
                                            icon={SearchX}
                                            title={t('common.noResults')}
                                        />
                                    ) : (
                                        <EmptyState bare title={empty} />
                                    )}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {data && data.totalPages > 1 && (
                <div className="flex items-center justify-between gap-4 text-sm">
                    <p className="text-muted-foreground">{count}</p>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label={t('common.previousPage')}
                            disabled={filters.page <= 1}
                            onClick={() => setPage(filters.page - 1)}
                        >
                            <ChevronLeft />
                        </Button>
                        <span className="tabular-nums">
                            {filters.page} / {data.totalPages}
                        </span>
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label={t('common.nextPage')}
                            disabled={filters.page >= data.totalPages}
                            onClick={() => setPage(filters.page + 1)}
                        >
                            <ChevronRight />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

const LOADING_ROWS = [1, 2, 3, 4, 5];

export function SearchInput({ value, onChange, placeholder, className }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    className?: string;
}) {
    return (
        <div className={cn('relative', className)}>
            <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            />
            <Input
                type="search"
                value={value}
                onChange={e => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="pl-9"
            />
        </div>
    );
}
