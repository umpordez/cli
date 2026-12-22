import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';

// i18n imported for its side-effect (init must run before any t()
// is evaluated).
import i18n from './src/i18n';
import { ThemeProvider } from './src/contexts/ThemeContext';
import { DialogProvider } from './src/contexts/DialogContext';
import Routes from './src/routes';
import { toastConfig } from './src/components/ToastConfig';
import { initDb } from './src/services/db';
import { initReviewPrompt } from './src/services/review-prompt';
import { hideSplash, keepSplash } from './src/services/splash';

keepSplash();

// If the first screen never mounts, don't hang on the splash.
const SPLASH_FALLBACK_MS = 5000;

export default function App() {
    const [ready, setReady] = useState<boolean>(false);
    const [error, setError] = useState<Error | null>(null);

    // The native splash covers the migrations, so screens can assume
    // every table exists. Routes hides it once the first screen is
    // mounted, so it fades straight into that screen.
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
            <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
                <Text>{i18n.t('errors.database')}</Text>
                <Text>{error.message}</Text>
            </View>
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
