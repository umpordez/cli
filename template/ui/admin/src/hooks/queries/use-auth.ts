import { useQuery, useMutation } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { queryKeys } from '@/lib/query-keys';
import type { Account, Role } from '@/lib/types';

export interface UserAccount {
    account: Account;
    role: Role;
}

export function useUserAccounts() {
    return useQuery({
        queryKey: queryKeys.auth.userAccounts(),
        queryFn: async () => {
            const { accounts } = await fetchApi<{
                accounts: UserAccount[];
            }>('user/accounts');
            return accounts;
        }
    });
}

export function useUpdateProfile() {
    return useMutation({
        mutationFn: (data: {
            name: string;
            email: string;
            current_password?: string;
        }) =>
            fetchApi('user/update-profile', data, 'POST')
    });
}

export function useChangePassword() {
    return useMutation({
        mutationFn: (data: {
            current_password: string;
            new_password: string;
        }) => fetchApi('user/change-password', data, 'POST')
    });
}

export function useUploadAvatar() {
    return useMutation({
        mutationFn: (file: File) => {
            const formData = new FormData();
            formData.append('avatar', file);
            return fetchApi('user/avatar', formData, 'POST');
        }
    });
}

export function useDeleteAvatar() {
    return useMutation({
        mutationFn: () => fetchApi('user/avatar', null, 'DELETE')
    });
}
