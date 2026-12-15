import Constants from 'expo-constants';
import { Platform } from 'react-native';

// The public Site API — no login needed. Routes live in
// server/apps/site-api/routes/.
const LOCAL_PORT = {{SITE_API_PORT}};
const PROD_URL = 'https://api-site.{{DOMAIN}}';

// hostUri is "192.168.x.x:8081" (Metro) in development; same machine,
// other port, so a physical device reaches the API over the LAN.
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
    baseApiUrl: __DEV__ ? getLocalApiUrl() : PROD_URL
};
