import { useQuery, useMutation } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';

export interface McpToken {
    id: string;
    name: string;
    can_write: boolean;
    expires_at: string;
    utc_last_used_on: string | null;
    utc_created_on: string;
}

export interface CreateMcpTokenData {
    name: string;
    days: 30 | 90 | 365;
    can_write: boolean;
}

const refresh = () => invalidate(queryKeys.mcpTokens.all);

export function useMcpTokens() {
    return useQuery({
        queryKey: queryKeys.mcpTokens.list(),
        queryFn: async () => {
            const { tokens } = await fetchApi<{
                tokens: McpToken[];
            }>('user/mcp-tokens');
            return tokens;
        }
    });
}

export function useCreateMcpToken(
    receiveUncachedSecret: (secret: string) => void
) {
    return useMutation({
        mutationFn: async (data: CreateMcpTokenData): Promise<void> => {
            const { token } = await fetchApi<{ token: string }>(
                'user/mcp-tokens', data, 'POST'
            );
            receiveUncachedSecret(token);
        },
        onSuccess: refresh
    });
}

export function useRevokeMcpToken() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi(`user/mcp-tokens/${id}`, null, 'DELETE'),
        onSuccess: refresh
    });
}
