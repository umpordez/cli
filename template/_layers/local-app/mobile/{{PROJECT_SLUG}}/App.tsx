import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';
import * as SplashScreen from 'expo-splash-screen';

// i18n imported for its side-effect (init must run before any t()
// is evaluated).
import i18n from './src/i18n';
import { ThemeProvider } from './src/contexts/ThemeContext';
import Routes from './src/routes';
import { toastConfig } from './src/components/ToastConfig';
import { initDb } from './src/services/db';

SplashScreen.preventAutoHideAsync().catch(err => {
    console.warn('[startup] splash error:', err);
});

export default function App() {
    const [ready, setReady] = useState<boolean>(false);
    const [error, setError] = useState<Error | null>(null);

    // The native splash covers the migrations, so screens can assume
    // every table exists.
    useEffect(() => {
        initDb()
            .then(() => setReady(true))
            .catch((err: Error) => {
                console.error('[startup] database error:', err);
                setError(err);
            })
            .finally(() => {
                SplashScreen.hideAsync().catch(err => {
                    console.warn('[startup] splash error:', err);
                });
            });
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
                    <Routes />
                    <Toast config={toastConfig} />
                </ThemeProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
