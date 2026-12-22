import Constants from 'expo-constants';
import { Platform } from 'react-native';

const LOCAL_PORT = {{API_PORT}};

// Force local server even in production builds (toggle for dev-on-device).
const FORCE_LOCAL = false;

const isExpoGo = Constants.appOwnership === 'expo';
const isPhysicalDevice = Constants.isDevice === true;

// Constants.expoConfig.hostUri gives "192.168.x.x:8081" when running via Expo
// Go on a physical device. Replace Metro's port with our API port so the
// device can reach the dev machine on the LAN.
function getLocalApiUrl(): string {
    const hostUri = Constants.expoConfig?.hostUri
        ?? (Constants as unknown as { manifest?: { debuggerHost?: string } })
            .manifest?.debuggerHost;
    if (hostUri) {
        const ip = hostUri.split(':')[0];
        return `http://${ip}:${LOCAL_PORT}`;
    }
    // Android emulator / iOS simulator fallbacks
    return Platform.OS === 'android'
        ? `http://10.0.2.2:${LOCAL_PORT}`
        : `http://localhost:${LOCAL_PORT}`;
}

const isProdBuild = !FORCE_LOCAL && !__DEV__;
const baseApiUrl = isProdBuild
    ? 'https://api.{{DOMAIN}}'
    : getLocalApiUrl();

const APP_VERSION = '0.1.0';

// Google OAuth client IDs.
// Create at: console.cloud.google.com → Credentials → OAuth 2.0
//   Web client    → used as the audience in the server-side flow
//   iOS client    → bundle identifier must match {{IOS_BUNDLE_ID}}
// Both are public values (safe to ship in the app bundle).
const GOOGLE_CLIENT_ID = 'TODO_GOOGLE_WEB_CLIENT_ID';
const GOOGLE_IOS_CLIENT_ID = 'TODO_GOOGLE_IOS_CLIENT_ID';

// Splash behavior. `false` (instant show-up) hides the native splash the
// moment fonts load — the app feels immediate, no decorative delay.
// `true` plays the AnimatedSplash (glow + logo + pulse) before the app
// appears. Set at scaffold time via `umpordez create`.
export const SPLASH_ANIMATED = {{SPLASH_ANIMATED}};

// Sign-in providers, chosen at scaffold time via `umpordez create`.
// Email+password always ships; these gate the extra buttons on
// AuthLanding. Flipping appleAuth back on also requires restoring
// `usesAppleSignIn` + the `expo-apple-authentication` plugin in
// app.json (the scaffold strips them when Apple is disabled so iOS
// builds don't demand the Sign in with Apple capability).
const GOOGLE_AUTH_ENABLED = {{AUTH_GOOGLE_ENABLED}};
const APPLE_AUTH_ENABLED = {{AUTH_APPLE_ENABLED}};

// In-app purchases, chosen at scaffold time via `umpordez create`.
// When disabled the expo-iap dependency, config plugin and Android
// BILLING permission were stripped from the scaffold — PremiumGate
// renders its children unlocked and the iap service no-ops. To turn
// IAP on later: `npx expo install expo-iap`, add "expo-iap" to
// app.json plugins, re-add com.android.vending.BILLING, restore the
// try/require in src/services/iap/index.ts and flip this to true.
const IAP_ENABLED = {{IAP_ENABLED}};

// Where "Rate the app" sends people. Empty hides the row: fill each
// one when the app is live in that store.
//   App Store: the number in App Store Connect → App Information →
//              Apple ID (the 1234567890 of apps.apple.com/app/id…)
//   Play:      the package, {{ANDROID_PACKAGE}}
const APP_STORE_ID = '';
const PLAY_PACKAGE = '';

if (__DEV__) {
    console.log(
        `[config] API: ${baseApiUrl} | prod=${isProdBuild} `
        + `| expoGo=${isExpoGo} | physical=${isPhysicalDevice}`
    );
}

export default {
    isProd: isProdBuild,
    baseApiUrl,
    isExpoGo,
    isPhysicalDevice,
    version: APP_VERSION,
    googleClientId: GOOGLE_CLIENT_ID,
    googleIosClientId: GOOGLE_IOS_CLIENT_ID,
    googleAuth: GOOGLE_AUTH_ENABLED,
    appleAuth: APPLE_AUTH_ENABLED,
    iap: IAP_ENABLED,
    store: { appStoreId: APP_STORE_ID, playPackage: PLAY_PACKAGE },
    scheme: '{{MOBILE_SCHEME}}'
};
