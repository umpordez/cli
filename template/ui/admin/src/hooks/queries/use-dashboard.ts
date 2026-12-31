import { useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { queryKeys } from '@/lib/query-keys';
import type { ListedAccount } from '@shared/account';

const STALE_TIME = 1000 * 60 * 2;

export interface ChartDataPoint {
    date: string;
    count: number;
}

export interface AdminDashboardData {
    stats: { users: number; accounts: number };
    recentUsers: {
        id: string;
        name: string;
        email: string;
        utc_created_on: string;
    }[];
    recentAccounts: ListedAccount[];
    usersByDay: ChartDataPoint[];
}

export interface AccountDashboardData {
    stats: { members: number };
    membersByDay: ChartDataPoint[];
}

export function useAdminDashboard() {
    return useQuery({
        queryKey: queryKeys.dashboard.admin(),
        queryFn: () => fetchApi<AdminDashboardData>('admin/dashboard'),
        staleTime: STALE_TIME
    });
}

export function useAccountDashboard(accountId: string) {
    return useQuery({
        queryKey: queryKeys.dashboard.account(accountId),
        queryFn: () => fetchApi<AccountDashboardData>(
            `account/${accountId}/dashboard`
        ),
        staleTime: STALE_TIME
    });
}
