import { isMcpOnly } from './components.mjs';

export function isLocalApp(details) {
    return !!details.components.mobile
        && details.mobileStarter === 'local';
}

export function isLocalWeb(details) {
    return !!details.components.localWeb;
}

export function hasWorker(details) {
    return isLocalWeb(details) && !!details.worker;
}

export function hasMcp(details) {
    return isLocalWeb(details) && !!details.mcp;
}

export function hasMcpServer(details) {
    return !isLocalWeb(details) && !!details.components.mcp;
}

export function hasMcpApp(details) {
    return hasMcpServer(details) && !!details.components.server;
}

export function hasDeploy(details) {
    const c = details.components;
    return !isLocalWeb(details)
        && !!(c.server || c.adminUi || c.site || c.mcp);
}

export function isFullApp(details) {
    return !!details.components.mobile && !isLocalApp(details);
}

export function docFlags(details) {
    const c = details.components;
    const isFull = isFullApp(details);
    const apple = isFull && details.authApple !== false;
    const google = isFull && details.authGoogle !== false;
    return {
        server: !!c.server,
        admin: !!c.adminUi,
        site: !!c.site,
        mobile: !!c.mobile,
        deploy: hasDeploy(details),
        localWeb: isLocalWeb(details),
        worker: hasWorker(details),
        mcp: hasMcp(details),
        mcpServer: hasMcpServer(details),
        mcpOnly: isMcpOnly(c),
        localApp: isLocalApp(details),
        fullApp: isFull,
        sync: !!c.server && isFull,
        apple,
        google,
        social: apple || google,
        iap: isFull && details.iap !== false,
        storeKit: hasStoreKit(details),
        brand: hasBrand(details),
        templateSource: false
    };
}

export function hasBrand({ components: c }) {
    return !!(c.mobile || c.site || c.adminUi);
}

export function hasStoreKit(details) {
    return !!details.components.mobile && details.storeKit !== false;
}
