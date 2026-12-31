import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export default function PremiumStatusRefresher() {
    const { refreshPremiumStatus, signed } = useAuth();
    const ref = useRef(refreshPremiumStatus);
    ref.current = refreshPremiumStatus;

    useEffect(() => {
        if (!signed) {
            return;
        }
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                ref.current().catch(err => {
                    console.warn('[premium] refresh error:', err);
                });
            }
        });
        return () => sub.remove();
    }, [signed]);

    return null;
}
