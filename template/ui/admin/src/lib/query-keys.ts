export interface PaginationFilters {
    page?: number;
    limit?: number;
    search?: string | undefined;
}

export const queryKeys = {
    users: {
        all: ['users'] as const,
        lists: () => [...queryKeys.users.all, 'list'] as const,
        list: (filters: PaginationFilters) => [...queryKeys.users.lists(), filters] as const,
        details: () => [...queryKeys.users.all, 'detail'] as const,
        detail: (id: string) => [...queryKeys.users.details(), id] as const
    },

    accounts: {
        all: ['accounts'] as const,
        lists: () => [...queryKeys.accounts.all, 'list'] as const,
        list: (filters: PaginationFilters) => [...queryKeys.accounts.lists(), filters] as const,
        details: () => [...queryKeys.accounts.all, 'detail'] as const,
        detail: (id: string) => [...queryKeys.accounts.details(), id] as const
    },

    dashboard: {
        all: ['dashboard'] as const,
        admin: () => [...queryKeys.dashboard.all, 'admin'] as const,
        account: (accountId: string) => [...queryKeys.dashboard.all, 'account', accountId] as const
    },

    members: {
        all: ['members'] as const,
        list: (accountId: string, filters?: PaginationFilters) =>
            [...queryKeys.members.all, accountId, filters] as const,
    },

    //: if mcpServer server
    mcpTokens: {
        all: ['mcp-tokens'] as const,
        list: () => [...queryKeys.mcpTokens.all, 'list'] as const
    },

    //: end
    auth: {
        all: ['auth'] as const,
        userAccounts: () => [...queryKeys.auth.all, 'user-accounts'] as const
    }
};
