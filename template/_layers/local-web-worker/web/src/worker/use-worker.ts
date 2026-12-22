import { useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { WorkerState } from '@shared/worker';

const KEY = ['worker'];

/** Asked again every so often, and sooner while a run is going. */
export function useWorker() {
    return useQuery({
        queryKey: KEY,
        queryFn: () => fetchApi<WorkerState>('worker'),
        refetchInterval: ({ state }) => state.data?.running ? 1000 : 10_000
    });
}

export function useRunWorker() {
    return useMutation({
        mutationFn: () => fetchApi('worker/run', {}, 'POST'),
        onSuccess: () => invalidate(KEY)
    });
}
