import {
    useQuery,
    useMutation,
    keepPreviousData
} from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { queryKeys, type PaginationFilters } from '@/lib/query-keys';
import type { ListedAccount } from '@shared/account';
import type { Page } from '@shared/page';

export function useAccounts(filters: PaginationFilters) {
    return useQuery({
        queryKey: queryKeys.accounts.list(filters),
        placeholderData: keepPreviousData,
        queryFn: () => fetchApi<Page<ListedAccount>>('admin/accounts', filters)
    });
}

export function useUpdateAccountSettings(accountId: string) {
    return useMutation({
        mutationFn: (data: { name: string }) =>
            fetchApi(`account/${accountId}/settings`, data, 'POST'),
        onSuccess: () => invalidate(
            queryKeys.accounts.all,
            queryKeys.auth.userAccounts()
        )
    });
}

export function useDeleteAccount(accountId: string) {
    return useMutation({
        mutationFn: () =>
            fetchApi(`account/${accountId}/delete`, null, 'DELETE'),
        onSuccess: () => invalidate(
            queryKeys.accounts.all,
            queryKeys.auth.userAccounts(),
            queryKeys.dashboard.admin()
        )
    });
}
