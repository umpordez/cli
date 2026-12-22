import Constants from 'expo-constants';
import { Platform } from 'react-native';

const LOCAL_PORT = {{API_PORT}};

const FORCE_LOCAL = false;

const isExpoGo = Constants.appOwnership === 'expo';
const isPhysicalDevice = Constants.isDevice === true;

function getLocalApiUrl(): string {
    const hostUri = Constants.expoConfig?.hostUri
        ?? (Constants as unknown as { manifest?: { debuggerHost?: string } })
            .manifest?.debuggerHost;
    if (hostUri) {
        const ip = hostUri.split(':')[0];
        return `http://${ip}:${LOCAL_PORT}`;
    }
    return Platform.OS === 'android'
        ? `http://10.0.2.2:${LOCAL_PORT}`
        : `http://localhost:${LOCAL_PORT}`;
}

const isProdBuild = !FORCE_LOCAL && !__DEV__;
const baseApiUrl = isProdBuild
    ? 'https://api.{{DOMAIN}}'
    : getLocalApiUrl();

const APP_VERSION = '0.1.0';

const GOOGLE_CLIENT_ID = 'TODO_GOOGLE_WEB_CLIENT_ID';
const GOOGLE_IOS_CLIENT_ID = 'TODO_GOOGLE_IOS_CLIENT_ID';

export const SPLASH_ANIMATED = {{SPLASH_ANIMATED}};

const GOOGLE_AUTH_ENABLED = {{AUTH_GOOGLE_ENABLED}};
const APPLE_AUTH_ENABLED = {{AUTH_APPLE_ENABLED}};

const IAP_ENABLED = {{IAP_ENABLED}};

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
