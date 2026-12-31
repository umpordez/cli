import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';
import { useAuth } from '@/contexts/AuthContext';
import {
    SignInRefused,
    type BaseSignIn
} from '@/services/sign-in/base-sign-in';

export function useSocialSignIn(onDone: () => void) {
    const { signInWith } = useAuth();
    const { t } = useTranslation();
    const [running, setRunning] = useState<BaseSignIn['name'] | null>(null);
    const [error, setError] = useState<string>('');

    function showError(message: string) {
        setError(message);
        Toast.show({
            type: 'error',
            text1: t('auth.landing.signInFailed'),
            text2: message,
            position: 'top'
        });
    }

    async function start(provider: BaseSignIn) {
        if (running) {
            return;
        }
        setError('');
        setRunning(provider.name);
        try {
            const request = await provider.askPerson();
            if (!request) {
                return;
            }
            const result = await signInWith(request());
            if (!result.success) {
                showError(result.error);
                return;
            }
            Toast.show({
                type: 'success',
                text1: t('auth.landing.success'),
                position: 'top',
                visibilityTime: 2000
            });
            onDone();
        } catch (err) {
            console.warn(`[auth] ${provider.name} error:`, err);
            showError(err instanceof SignInRefused
                ? err.message
                : provider.explainFailure());
        } finally {
            setRunning(null);
        }
    }

    return { running, error, start };
}

export type SocialSignIn = ReturnType<typeof useSocialSignIn>;
