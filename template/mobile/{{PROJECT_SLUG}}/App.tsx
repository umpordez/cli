import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import * as SplashScreen from 'expo-splash-screen';

import { ThemeProvider } from './src/contexts/ThemeContext';
import { AuthProvider } from './src/contexts/AuthContext';
import Routes from './src/routes';
import AnimatedSplash from './src/components/AnimatedSplash';
import { toastConfig } from './src/components/ToastConfig';

// Hide the native splash screen so our AnimatedSplash takes over the
// transition. Best-effort — if the call fails (rare), we just continue.
SplashScreen.preventAutoHideAsync().catch(() => { /* best-effort */ });

export default function App() {
    const [splashDone, setSplashDone] = useState<boolean>(false);

    useEffect(() => {
        SplashScreen.hideAsync().catch(() => { /* best-effort */ });
    }, []);

    return (
        <SafeAreaProvider>
            <ThemeProvider>
                <AuthProvider>
                    <Routes />
                    <Toast config={toastConfig} />
                </AuthProvider>
            </ThemeProvider>

            {!splashDone && (
                <AnimatedSplash onDone={() => setSplashDone(true)} />
            )}
        </SafeAreaProvider>
    );
}
