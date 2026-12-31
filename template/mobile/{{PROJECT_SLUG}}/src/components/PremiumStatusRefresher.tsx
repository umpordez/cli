import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export default function PremiumStatusRefresher() {
    const { refreshPremiumStatus, signed } = useAuth();

    useEffect(() => {
        if (!signed) {
            return;
        }
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                refreshPremiumStatus().catch(err => {
                    console.warn('[premium] refresh error:', err);
                });
            }
        });
        return () => sub.remove();
    }, [signed, refreshPremiumStatus]);

    return null;
}
