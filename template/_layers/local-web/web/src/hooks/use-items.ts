import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { ItemFilters, ItemInput, ItemPage } from '@shared/items';

const QUERY_KEY = ['items'];
const refresh = () => invalidate(QUERY_KEY);

export function useItems(filters: ItemFilters) {
    return useQuery({
        queryKey: [...QUERY_KEY, filters],
        placeholderData: keepPreviousData,
        queryFn: () => fetchApi<ItemPage>('items', filters)
    });
}

export function useSaveItem() {
    return useMutation({
        mutationFn: ({ id, ...data }: Partial<ItemInput> & { id?: string | undefined }) =>
            id
                ? fetchApi(`items/${id}`, data, 'PATCH')
                : fetchApi('items', data, 'POST'),
        onSuccess: refresh
    });
}

export function useDeleteItem() {
    return useMutation({
        mutationFn: (id: string) => fetchApi(`items/${id}`, undefined, 'DELETE'),
        onSuccess: refresh
    });
}
