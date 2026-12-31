import { Platform } from 'react-native';
import { z } from 'zod';
import i18n from '@/i18n';
import { apiUser } from '../api';
import { fetchApi } from '../fetch-api';
import type { NativePurchase } from './store';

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

function receiptOf(purchase: NativePurchase): object | null {
    const { transactionId, originalTransactionIdentifierIOS } = purchase;
    if (Platform.OS !== 'ios') {
        return {
            platform: 'android',
            purchaseToken: purchase.purchaseToken,
            productId: purchase.productId,
            purchaseData: purchase.dataAndroid ?? null,
            dataSignature: purchase.signatureAndroid ?? null
        };
    }
    return transactionId ? {
        platform: 'ios',
        originalTransactionId:
            originalTransactionIdentifierIOS ?? transactionId,
        transactionId
    } : null;
}

export async function validateWithServer(
    purchase: NativePurchase,
    token: string
): Promise<ValidateResponse> {
    const body = receiptOf(purchase);
    if (!body) {
        return { ok: false, message: 'No transaction data on purchase' };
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
            message: (err as Error).message ?? i18n.t('errors.network')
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
