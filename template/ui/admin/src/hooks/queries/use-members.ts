import {
    useQuery,
    useMutation,
    keepPreviousData
} from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { queryKeys, type PaginationFilters } from '@/lib/query-keys';
import type { Page, Role } from '@/lib/types';

export interface Member {
    id: string;
    name: string;
    email: string;
    role: Role;
    utc_created_on: string;
}

export interface AddMemberData {
    email: string;
    role: Role;
    name?: string;
    password?: string;
}

const refresh = () => invalidate(queryKeys.members.all);

export function useMembers(accountId: string, filters: PaginationFilters) {
    return useQuery({
        queryKey: queryKeys.members.list(accountId, filters),
        placeholderData: keepPreviousData,
        queryFn: () => fetchApi<Page<Member>>(
            `account/${accountId}/members`, filters
        )
    });
}

export function useAddMember(accountId: string) {
    return useMutation({
        mutationFn: (data: AddMemberData) =>
            fetchApi(`account/${accountId}/members`, data, 'POST'),
        onSuccess: refresh
    });
}

export function useUpdateMemberRole(accountId: string) {
    return useMutation({
        mutationFn: ({ userId, role }: { userId: string; role: Role }) =>
            fetchApi(
                `account/${accountId}/members/${userId}`, { role }, 'POST'
            ),
        onSuccess: refresh
    });
}

export function useRemoveMember(accountId: string) {
    return useMutation({
        mutationFn: (userId: string) => fetchApi(
            `account/${accountId}/members/${userId}`, null, 'DELETE'
        ),
        onSuccess: refresh
    });
}
