import { Platform } from 'react-native';
import i18n from '@/i18n';
import { TimeoutError, withTimeout } from '@/utils/async';
import {
    connectIAP, store,
    type Listener, type NativePurchase, type StoreError, type StoreModule
} from './store';

const PURCHASE_TIMEOUT_MS = 60_000;
const CANCEL_CODES = ['user-cancelled', 'E_USER_CANCELLED'];
const OWNED_CODES = ['already-owned', 'E_ALREADY_OWNED'];

class Purchase {
    private listeners: Listener[] = [];

    constructor(
        private readonly iap: StoreModule,
        private readonly productId: string,
        private readonly offerToken: string | null
    ) {}

    async run(): Promise<NativePurchase> {
        try {
            const purchase = await withTimeout(
                this.askStore(), PURCHASE_TIMEOUT_MS, 'purchase'
            );
            this.finish(purchase);
            return purchase;
        } catch (err) {
            return await this.recoverFrom(err as StoreError);
        } finally {
            this.stopListening();
        }
    }

    private askStore(): Promise<NativePurchase> {
        return new Promise((resolve, reject) => {
            this.listeners = [
                this.iap.purchaseUpdatedListener(resolve),
                this.iap.purchaseErrorListener(reject)
            ];
            this.iap.requestPurchase({ request: this.request(), type: 'subs' })
                .catch(reject);
        });
    }

    private request(): object {
        const { productId: sku, offerToken } = this;
        if (Platform.OS === 'ios') {
            return { apple: { sku } };
        }
        return {
            google: {
                skus: [sku],
                ...offerToken && {
                    subscriptionOffers: [{ sku, offerToken }]
                }
            }
        };
    }

    private finish(purchase: NativePurchase): void {
        if (Platform.OS !== 'ios') {
            return;
        }
        this.iap.finishTransaction({ purchase, isConsumable: false })
            .catch(err => {
                console.warn('[iap] finishTransaction failed:', err);
            });
    }

    private async recoverFrom(err: StoreError): Promise<NativePurchase> {
        const { code = '', message } = err;
        if (err instanceof TimeoutError) {
            throw new Error(i18n.t('errors.iapTimeout'));
        }
        if (CANCEL_CODES.includes(code)) {
            throw new Error('cancelled');
        }
        if (OWNED_CODES.includes(code)) {
            return this.findOwned();
        }
        throw new Error(message ?? i18n.t('errors.iapFailed'));
    }

    private async findOwned(): Promise<NativePurchase> {
        const owned = await this.listOwned();
        const purchase = owned.find(p => p.productId === this.productId)
            ?? owned[0];
        if (!purchase) {
            throw new Error(i18n.t('errors.iapOwned'));
        }
        return purchase;
    }

    private async listOwned(): Promise<NativePurchase[]> {
        try {
            return await this.iap.getAvailablePurchases();
        } catch (err) {
            console.warn('[iap] getAvailablePurchases failed:', err);
            return [];
        }
    }

    private stopListening(): void {
        for (const listener of this.listeners) {
            listener.remove();
        }
    }
}

export async function purchaseSubscription(
    productId: string,
    offerToken: string | null = null
): Promise<NativePurchase> {
    if (!store) {
        throw new Error(i18n.t('errors.iapUnavailable'));
    }
    if (!await connectIAP()) {
        throw new Error(i18n.t('errors.iapConnection'));
    }
    return new Purchase(store, productId, offerToken).run();
}
