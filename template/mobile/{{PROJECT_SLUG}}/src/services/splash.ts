import * as SplashScreen from 'expo-splash-screen';

let hidden = false;

export function keepSplash() {
    SplashScreen.preventAutoHideAsync().catch(err => {
        console.warn('[startup] splash error:', err);
    });
    SplashScreen.setOptions({ fade: true, duration: 250 });
}

export function hideSplash() {
    if (hidden) {
        return;
    }
    hidden = true;
    SplashScreen.hideAsync().catch(err => {
        console.warn('[startup] splash error:', err);
    });
}
