import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';

import './src/i18n';
import { ThemeProvider } from './src/contexts/ThemeContext';
import { AuthProvider } from './src/contexts/AuthContext';
import { DialogProvider } from './src/contexts/DialogContext';
import Routes from './src/routes';
import AnimatedSplash from './src/components/AnimatedSplash';
import { toastConfig } from './src/components/ToastConfig';
import { initDb } from './src/services/db';
import { syncAllContent } from './src/services/content';
import { initReviewPrompt } from './src/services/review-prompt';
import { hideSplash, keepSplash } from './src/services/splash';
import { SPLASH_ANIMATED } from './src/config';

keepSplash();

const SPLASH_FALLBACK_MS = 5000;

function syncContent(when: string): void {
    syncAllContent().catch(err => {
        console.warn(`[${when}] content sync error:`, err);
    });
}

export default function App() {
    const [splashDone, setSplashDone] = useState<boolean>(!SPLASH_ANIMATED);

    useEffect(() => {
        if (SPLASH_ANIMATED) {
            hideSplash();
        }
        const fallback = setTimeout(() => {
            hideSplash();
            setSplashDone(true);
        }, SPLASH_FALLBACK_MS);

        void initReviewPrompt();

        initDb()
            .then(() => syncContent('startup'))
            .catch(err => console.error('[startup] init error:', err));

        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                syncContent('foreground');
            }
        });
        return () => {
            sub.remove();
            clearTimeout(fallback);
        };
    }, []);

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <ThemeProvider>
                    <DialogProvider>
                        <AuthProvider>
                            <Routes />
                        </AuthProvider>
                    </DialogProvider>
                    <Toast config={toastConfig} />
                </ThemeProvider>

                {SPLASH_ANIMATED && !splashDone && (
                    <AnimatedSplash onDone={() => setSplashDone(true)} />
                )}
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
