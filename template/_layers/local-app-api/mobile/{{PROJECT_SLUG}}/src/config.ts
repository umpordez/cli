import Constants from 'expo-constants';
import { Platform } from 'react-native';

const LOCAL_PORT = {{SITE_API_PORT}};
const PROD_URL = 'https://api-site.{{DOMAIN}}';

const APP_STORE_ID = '';
const PLAY_PACKAGE = '';

function getLocalApiUrl(): string {
    const host = Constants.expoConfig?.hostUri?.split(':')[0];
    if (host) {
        return `http://${host}:${LOCAL_PORT}`;
    }
    return Platform.OS === 'android'
        ? `http://10.0.2.2:${LOCAL_PORT}`
        : `http://localhost:${LOCAL_PORT}`;
}

export default {
    scheme: '{{MOBILE_SCHEME}}',
    baseApiUrl: __DEV__ ? getLocalApiUrl() : PROD_URL,
    store: { appStoreId: APP_STORE_ID, playPackage: PLAY_PACKAGE }
};
