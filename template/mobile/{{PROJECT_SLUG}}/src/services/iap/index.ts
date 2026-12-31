import { Platform } from 'react-native';
import i18n from '@/i18n';
import { z } from 'zod';
import { fetchApi } from '../fetch-api';
import { apiUser } from '../api';

interface IAPNative {
    initConnection: () => Promise<unknown>;
    endConnection: () => unknown;
    fetchProducts: (args: {
        skus: string[];
        type: 'subs' | 'in-app';
    }) => Promise<RawProduct[] | null>;
    requestPurchase: (args: unknown) => Promise<unknown>;
    purchaseUpdatedListener: (
        cb: (purchase: NativePurchase) => void
    ) => { remove: () => void };
    purchaseErrorListener: (
        cb: (err: { code?: string; message?: string }) => void
    ) => { remove: () => void };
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

let _iap: IAPNative | null = null;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    _iap = require('expo-iap') as IAPNative;
} catch {
    console.info('[iap] expo-iap not available (Expo Go): IAP disabled');
}

export const PRODUCT_IDS = {
    monthly: '{{PROJECT_SLUG_UNDERSCORE}}_premium_monthly',
    annual:  '{{PROJECT_SLUG_UNDERSCORE}}_premium_annual'
} as const;

const PRODUCT_ID_LIST = Object.values(PRODUCT_IDS);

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

interface NativePurchase {
    transactionId?: string;
    originalTransactionIdentifierIOS?: string;
    purchaseToken?: string;
    productId?: string;
    dataAndroid?: string | null;
    signatureAndroid?: string | null;
}

let _connected = false;

export async function connectIAP(): Promise<boolean> {
    const iap = _iap;
    if (!iap) {
        return false;
    }
    if (_connected) {
        return true;
    }
    try {
        await iap.initConnection();
        _connected = true;
        return true;
    } catch (err) {
        console.warn('[iap] initConnection failed:', err);
        return false;
    }
}

export function disconnectIAP(): void {
    const iap = _iap;
    if (!iap) {
        return;
    }
    iap.endConnection();
    _connected = false;
}

function localizedPriceOf(product: RawProduct): string {
    if (Platform.OS === 'android') {
        const offerPrice = product.subscriptionOffers?.[0]?.displayPrice;
        if (offerPrice) {
            return offerPrice;
        }
    }
    return product.displayPrice ?? '';
}

export async function fetchProducts(): Promise<Product[]> {
    const iap = _iap;
    if (!iap) {
        return [];
    }
    await connectIAP();
    try {
        const subs = await iap.fetchProducts({
            skus: PRODUCT_ID_LIST as unknown as string[],
            type: 'subs'
        });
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

const PURCHASE_TIMEOUT_MS = 60_000;

export async function purchaseSubscription(
    productId: string,
    offerToken: string | null = null
): Promise<NativePurchase> {
    const iap = _iap;
    if (!iap) {
        throw new Error(i18n.t('errors.iapUnavailable'));
    }

    const ok = await connectIAP();
    if (!ok) {
        throw new Error(i18n.t('errors.iapConnection'));
    }

    const request = Platform.OS === 'ios'
        ? { apple: { sku: productId } }
        : {
            google: {
                skus: [productId],
                ...(offerToken
                    ? {
                        subscriptionOffers: [
                            { sku: productId, offerToken }
                        ]
                    }
                    : {})
            }
        };

    return new Promise<NativePurchase>((resolve, reject) => {
        let settled = false;
        function cleanup() {
            updateSub.remove();
            errorSub.remove();
            clearTimeout(timer);
        }

        const timer = setTimeout(() => {
            if (settled) {
                return;
            }
            settled = true;
            cleanup();
            reject(new Error(i18n.t('errors.iapTimeout')));
        }, PURCHASE_TIMEOUT_MS);

        const updateSub = iap.purchaseUpdatedListener(purchase => {
            if (settled) {
                return;
            }
            settled = true;
            cleanup();
            if (Platform.OS === 'ios') {
                iap.finishTransaction({ purchase, isConsumable: false })
                    .catch(() => {  });
            }
            resolve(purchase);
        });

        const errorSub = iap.purchaseErrorListener(err => {
            if (settled) {
                return;
            }
            settled = true;
            cleanup();
            const code = err?.code;
            if (
                code === 'user-cancelled'
                || code === 'E_USER_CANCELLED'
            ) {
                reject(new Error('cancelled'));
                return;
            }
            if (
                code === 'already-owned'
                || code === 'E_ALREADY_OWNED'
            ) {
                iap.getAvailablePurchases()
                    .then(purchases => {
                        const match = purchases?.find(
                            p => p.productId === productId
                        ) ?? purchases?.[0];
                        if (match) {
                            resolve(match);
                            return;
                        }
                        reject(new Error(i18n.t('errors.iapOwned')));
                    })
                    .catch(() => reject(
                        new Error(i18n.t('errors.iapOwned'))
                    ));
                return;
            }
            reject(new Error(err?.message ?? i18n.t('errors.iapFailed')));
        });

        iap.requestPurchase({ request, type: 'subs' }).catch(err => {
            if (settled) {
                return;
            }
            settled = true;
            cleanup();
            reject(new Error(
                (err as Error)?.message
                ?? i18n.t('errors.iapConnection')
            ));
        });
    });
}

export async function restorePurchases(): Promise<NativePurchase | null> {
    const iap = _iap;
    if (!iap) {
        return null;
    }
    await connectIAP();
    try {
        const purchases = await iap.getAvailablePurchases();
        if (!purchases?.length) {
            return null;
        }
        const valid = purchases
            .filter(p => p.productId
                && PRODUCT_ID_LIST.includes(
                    p.productId as typeof PRODUCT_ID_LIST[number]
                )
            )
            .sort((a, b) => {
                const aT = (a as { transactionDate?: number })
                    .transactionDate ?? 0;
                const bT = (b as { transactionDate?: number })
                    .transactionDate ?? 0;
                return bT - aT;
            });
        return valid[0] ?? null;
    } catch (err) {
        console.warn('[iap] restorePurchases failed:', err);
        return null;
    }
}

export async function openSubscriptionManagement(): Promise<boolean> {
    const iap = _iap;
    if (!iap) {
        return false;
    }
    try {
        if (Platform.OS === 'ios') {
            await iap.deepLinkToSubscriptions?.();
            return true;
        }
        await iap.deepLinkToSubscriptions?.({
            packageNameAndroid: '{{ANDROID_PACKAGE}}',
            skuAndroid: PRODUCT_IDS.annual
        });
        return true;
    } catch (err) {
        console.warn(
            '[iap] openSubscriptionManagement failed:',
            (err as Error)?.message
        );
        return false;
    }
}

const validateResponse = z.object({
    ok: z.boolean(),
    is_premium: z.boolean().optional(),
    user: apiUser.optional(),
    message: z.string().optional()
});

type ValidateResponse = z.infer<typeof validateResponse>;

const statusResponse = z.object({
    ok: z.boolean(),
    is_premium: z.boolean()
});

export async function validateWithServer(
    purchase: NativePurchase,
    token: string
): Promise<ValidateResponse> {
    let body: Record<string, unknown>;
    if (Platform.OS === 'ios') {
        const originalTransactionId =
            purchase.originalTransactionIdentifierIOS
            ?? purchase.transactionId;
        const transactionId = purchase.transactionId;
        if (!transactionId) {
            return {
                ok: false,
                message: 'No transaction data on purchase'
            };
        }
        body = { platform: 'ios', originalTransactionId, transactionId };
    } else {
        body = {
            platform: 'android',
            purchaseToken: purchase.purchaseToken,
            productId: purchase.productId,
            purchaseData: purchase.dataAndroid ?? null,
            dataSignature: purchase.signatureAndroid ?? null
        };
    }

    try {
        return await fetchApi('/api/iap/validate', validateResponse, {
            method: 'POST',
            token,
            body
        });
    } catch (err) {
        return {
            ok: false,
            message: (err as Error).message
                ?? i18n.t('errors.network')
        };
    }
}

export async function fetchPremiumStatus(token: string): Promise<{
    ok: boolean;
    is_premium: boolean;
}> {
    try {
        return await fetchApi('/api/iap/status', statusResponse, { token });
    } catch (err) {
        console.warn(
            '[iap] fetchPremiumStatus failed:',
            (err as Error).message
        );
        return { ok: false, is_premium: false };
    }
}
