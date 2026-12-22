import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';

// i18n imported for its side-effect (init must run before any t()
// is evaluated).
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

// If the first screen never mounts, don't hang on the splash. In
// Release there is no red box: without this a render-time crash would
// leave the splash up forever.
const SPLASH_FALLBACK_MS = 5000;

function syncContent(when: string): void {
    syncAllContent().catch(err => {
        console.warn(`[${when}] content sync error:`, err);
    });
}

export default function App() {
    // Instant show-up (SPLASH_ANIMATED = false) starts already "done":
    // no overlay ever mounts, and Routes hides the native splash once
    // the first screen is there.
    const [splashDone, setSplashDone] = useState<boolean>(!SPLASH_ANIMATED);

    useEffect(() => {
        // The AnimatedSplash overlay is already on screen and takes
        // over from the native one.
        if (SPLASH_ANIMATED) {
            hideSplash();
        }
        const fallback = setTimeout(() => {
            hideSplash();
            setSplashDone(true);
        }, SPLASH_FALLBACK_MS);

        void initReviewPrompt();

        // Nothing waits on this: screens read from SQLite, which
        // serves cached data while the network sync runs.
        initDb()
            .then(() => syncContent('startup'))
            .catch(err => console.error('[startup] init error:', err));

        // Every time the app comes back: probe the version and pull if
        // it changed. Cheap when nothing moved on the server.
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
