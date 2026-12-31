import { Platform } from 'react-native';

export interface Listener {
    remove: () => void;
}

export interface StoreError {
    code?: string;
    message?: string;
}

interface RawProduct {
    id: string;
    displayPrice?: string;
    subscriptionOffers?: Array<{
        displayPrice?: string;
        offerTokenAndroid?: string | null;
    }> | null;
}

export interface Product {
    id: string;
    localizedPrice: string;
    raw: RawProduct;
}

export interface NativePurchase {
    transactionId?: string;
    originalTransactionIdentifierIOS?: string;
    purchaseToken?: string;
    productId?: string;
    transactionDate?: number;
    dataAndroid?: string | null;
    signatureAndroid?: string | null;
}

export interface StoreModule {
    initConnection: () => Promise<unknown>;
    endConnection: () => unknown;
    fetchProducts: (args: {
        skus: string[];
        type: 'subs' | 'in-app';
    }) => Promise<RawProduct[] | null>;
    requestPurchase: (args: unknown) => Promise<unknown>;
    purchaseUpdatedListener: (
        cb: (purchase: NativePurchase) => void
    ) => Listener;
    purchaseErrorListener: (cb: (err: StoreError) => void) => Listener;
    finishTransaction: (args: {
        purchase: NativePurchase;
        isConsumable?: boolean;
    }) => Promise<unknown>;
    getAvailablePurchases: () => Promise<NativePurchase[]>;
    deepLinkToSubscriptions?: (args?: {
        packageNameAndroid?: string;
        skuAndroid?: string;
    } | null) => Promise<unknown>;
}

function loadStore(): StoreModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-iap') as StoreModule;
    } catch {
        console.info('[iap] expo-iap not available (Expo Go): IAP disabled');
        return null;
    }
}

export const store = loadStore();

export const PRODUCT_IDS = {
    monthly: '{{PROJECT_SLUG_UNDERSCORE}}_premium_monthly',
    annual:  '{{PROJECT_SLUG_UNDERSCORE}}_premium_annual'
} as const;

const SKUS: string[] = Object.values(PRODUCT_IDS);

let _connected = false;

export async function connectIAP(): Promise<boolean> {
    if (!store || _connected) {
        return _connected;
    }
    try {
        await store.initConnection();
        _connected = true;
    } catch (err) {
        console.warn('[iap] initConnection failed:', err);
    }
    return _connected;
}

export function disconnectIAP(): void {
    store?.endConnection();
    _connected = false;
}

function localizedPriceOf(product: RawProduct): string {
    const offerPrice = Platform.OS === 'android'
        && product.subscriptionOffers?.[0]?.displayPrice;
    return offerPrice || (product.displayPrice ?? '');
}

export async function fetchProducts(): Promise<Product[]> {
    if (!store) {
        return [];
    }
    await connectIAP();
    try {
        const subs = await store.fetchProducts({ skus: SKUS, type: 'subs' });
        return (subs ?? []).map(raw => ({
            id: raw.id,
            localizedPrice: localizedPriceOf(raw),
            raw
        }));
    } catch (err) {
        console.warn('[iap] fetchProducts failed:', err);
        return [];
    }
}

export async function restorePurchases(): Promise<NativePurchase | null> {
    if (!store) {
        return null;
    }
    await connectIAP();
    try {
        const purchases = await store.getAvailablePurchases();
        const [newest = null] = purchases
            .filter(({ productId = '' }) => SKUS.includes(productId))
            .sort((a, b) =>
                (b.transactionDate ?? 0) - (a.transactionDate ?? 0));
        return newest;
    } catch (err) {
        console.warn('[iap] restorePurchases failed:', err);
        return null;
    }
}

export async function openSubscriptionManagement(): Promise<boolean> {
    if (!store) {
        return false;
    }
    try {
        await store.deepLinkToSubscriptions?.(Platform.OS === 'ios'
            ? undefined
            : {
                packageNameAndroid: '{{ANDROID_PACKAGE}}',
                skuAndroid: PRODUCT_IDS.annual
            });
        return true;
    } catch (err) {
        console.warn('[iap] openSubscriptionManagement failed:', err);
        return false;
    }
}
