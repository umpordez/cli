import {
    useQuery,
    useMutation,
    keepPreviousData
} from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { queryKeys, type PaginationFilters } from '@/lib/query-keys';
import type { Page } from '@shared/page';
import type { Role } from '@shared/role';
import type { UserWithAccounts } from '@shared/user';

export interface SaveUserData {
    id?: string | undefined;
    name: string;
    email: string;
    role: Role;
    password?: string | undefined;
}

const refresh = () => invalidate(
    queryKeys.users.all,
    queryKeys.dashboard.admin()
);

export function useUsers(filters: PaginationFilters) {
    return useQuery({
        queryKey: queryKeys.users.list(filters),
        placeholderData: keepPreviousData,
        queryFn: () => fetchApi<Page<UserWithAccounts>>('admin/users', filters)
    });
}

export function useSaveUser() {
    return useMutation({
        mutationFn: ({ id, ...data }: SaveUserData) =>
            fetchApi(id ? `admin/users/${id}` : 'admin/users', data, 'POST'),
        onSuccess: refresh
    });
}

export function useDeleteUser() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi(`admin/users/${id}`, null, 'DELETE'),
        onSuccess: refresh
    });
}
