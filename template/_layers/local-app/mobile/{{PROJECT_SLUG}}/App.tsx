import { useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';
import { useTranslation } from 'react-i18next';

import './src/i18n';
import { ThemeProvider, useTheme } from './src/contexts/ThemeContext';
import { DialogProvider } from './src/contexts/DialogContext';
import Routes from './src/routes';
import { T } from './src/components/ui';
import { toastConfig } from './src/components/ToastConfig';
import { initDb } from './src/services/db';
import { initReviewPrompt } from './src/services/review-prompt';
import { hideSplash, keepSplash } from './src/services/splash';

keepSplash();

const SPLASH_FALLBACK_MS = 5000;

function DatabaseError({ error }: { error: Error }) {
    const { colors } = useTheme();
    const { t } = useTranslation();
    return (
        <View
            style={{
                flex: 1,
                justifyContent: 'center',
                gap: 8,
                padding: 24,
                backgroundColor: colors.bg
            }}
        >
            <StatusBar barStyle={colors.statusBar} />
            <T variant="h3">{t('errors.database')}</T>
            <T variant="small" tone="textSec">{error.message}</T>
        </View>
    );
}

export default function App() {
    const [ready, setReady] = useState<boolean>(false);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        const fallback = setTimeout(hideSplash, SPLASH_FALLBACK_MS);
        void initReviewPrompt();
        initDb()
            .then(() => setReady(true))
            .catch((err: Error) => {
                console.error('[startup] database error:', err);
                setError(err);
                hideSplash();
            });
        return () => clearTimeout(fallback);
    }, []);

    if (error) {
        return (
            <ThemeProvider>
                <DatabaseError error={error} />
            </ThemeProvider>
        );
    }

    if (!ready) {
        return null;
    }

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <ThemeProvider>
                    <DialogProvider>
                        <Routes />
                    </DialogProvider>
                    <Toast config={toastConfig} />
                </ThemeProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
