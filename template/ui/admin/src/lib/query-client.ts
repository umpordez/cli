import { QueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';

export function showError(error: unknown): void {
    toast.error((error as Error).message);
}

// A 4xx is the API saying no (not found, no access, too many
// requests): asking again gives the same answer.
function isRefusal(error: unknown): boolean {
    const { status = 0 } = error as { status?: number };
    return status >= 400 && status < 500;
}

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 1000 * 60 * 5,
            gcTime: 1000 * 60 * 30,
            refetchOnWindowFocus: false,
            retry: (failures, error) => failures < 1 && !isRefusal(error)
        },
        // Every failed mutation shows its message; pages only deal
        // with success.
        mutations: { onError: showError }
    }
});

/** Refetch everything under these keys. */
export function invalidate(...keys: QueryKey[]): void {
    for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
    }
}
