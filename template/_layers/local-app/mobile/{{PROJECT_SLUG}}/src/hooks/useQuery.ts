import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import i18n from '../i18n';

function reportError(err: unknown): void {
    console.error('[db] error:', err);
    Toast.show({ type: 'error', text1: i18n.t('errors.generic') });
}

/**
 * Read from a service and keep the screen in sync with the database.
 *
 *   const { data, mutate } = useQuery(listItems);
 *   mutate(() => createItem('x'));   // write, then re-read
 *
 * Re-reads whenever the screen gains focus. `load` must be stable: a
 * service function, or wrapped in useCallback. `mutate` resolves to
 * false when the write failed (the user already saw a toast).
 */
export function useQuery<T>(load: () => Promise<T>) {
    const [data, setData] = useState<T | null>(null);

    const reload = useCallback(async () => {
        try {
            setData(await load());
        } catch (err) {
            reportError(err);
        }
    }, [load]);

    useFocusEffect(useCallback(() => {
        void reload();
    }, [reload]));

    const mutate = useCallback(async (
        write: () => Promise<void>
    ): Promise<boolean> => {
        try {
            await write();
        } catch (err) {
            reportError(err);
            return false;
        }
        await reload();
        return true;
    }, [reload]);

    return { data, mutate };
}
