interface VerifyResult {
    active: boolean;
    until: Date | null;
    externalId: string;
}

const STUB_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function verifyAppleTransaction(args: {
    originalTransactionId: string;
    transactionId: string;
}): Promise<VerifyResult> {
    if (process.env.NODE_ENV === 'production') {
        throw new Error(
            'Apple IAP verification is a stub. Implement '
            + 'verifyAppleTransaction with App Store Server API '
            + 'before deploying to production.'
        );
    }
    return {
        active: true,
        until: new Date(Date.now() + STUB_TTL_MS),
        externalId: args.originalTransactionId
    };
}

export async function verifyGooglePurchase(args: {
    purchaseToken: string;
    productId: string;
}): Promise<VerifyResult> {
    if (process.env.NODE_ENV === 'production') {
        throw new Error(
            'Google IAP verification is a stub. Implement '
            + 'verifyGooglePurchase with the Google Play Developer '
            + 'API before deploying to production.'
        );
    }
    return {
        active: true,
        until: new Date(Date.now() + STUB_TTL_MS),
        externalId: args.purchaseToken
    };
}
