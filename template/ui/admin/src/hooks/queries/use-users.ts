import {
    useQuery,
    useMutation,
    keepPreviousData
} from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { queryKeys, type PaginationFilters } from '@/lib/query-keys';
import type { Page, Role } from '@/lib/types';

export interface User {
    id: string;
    name: string;
    email: string;
    role: Role;
    utc_created_on: string;
    accounts: { id: string; name: string; role: Role }[];
}

export interface SaveUserData {
    /** Absent when creating. */
    id?: string;
    name: string;
    email: string;
    role: Role;
    /** Optional when editing: absent keeps the current one. */
    password?: string;
}

const refresh = () => invalidate(
    queryKeys.users.all,
    queryKeys.dashboard.admin()
);

export function useUsers(filters: PaginationFilters) {
    return useQuery({
        queryKey: queryKeys.users.list(filters),
        placeholderData: keepPreviousData,
        queryFn: () => fetchApi<Page<User>>('admin/users', filters)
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
