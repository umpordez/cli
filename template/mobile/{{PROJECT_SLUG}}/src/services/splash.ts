import * as SplashScreen from 'expo-splash-screen';

/**
 * The native splash stays up until the first screen is mounted, then
 * cross-fades into it. Hiding earlier shows an empty frame between the
 * two (the database is ready, but the theme is still loading).
 */
let hidden = false;

export function keepSplash() {
    SplashScreen.preventAutoHideAsync().catch(err => {
        console.warn('[startup] splash error:', err);
    });
    SplashScreen.setOptions({ fade: true, duration: 250 });
}

/** Safe to call more than once: only the first call hides it. */
export function hideSplash() {
    if (hidden) {
        return;
    }
    hidden = true;
    SplashScreen.hideAsync().catch(err => {
        console.warn('[startup] splash error:', err);
    });
}
