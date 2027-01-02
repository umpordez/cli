import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { z } from 'zod';
import i18n from '@/i18n';
import { authResponse } from '../api';
import { fetchApi } from '../fetch-api';
import {
    BaseSignIn,
    SignInRefused,
    type SignInRequest
} from './base-sign-in';

const nonceResponse = z.object({ ok: z.boolean(), nonce: z.string() });

const CANCEL_CODES = ['ERR_REQUEST_CANCELED', 'ERR_CANCELED'];

class AppleSignIn extends BaseSignIn {
    readonly name = 'apple';

    async isAvailable(): Promise<boolean> {
        return Platform.OS === 'ios'
            && await AppleAuthentication.isAvailableAsync();
    }

    async askPerson(): Promise<SignInRequest | null> {
        const { nonce } = await fetchApi(
            '/api/auth/apple/nonce', nonceResponse, { method: 'POST' }
        );
        const credential = await this.openSheet(nonce);
        if (!credential) {
            return null;
        }
        const { identityToken, fullName } = credential;
        if (!identityToken) {
            throw new SignInRefused(
                i18n.t('auth.landing.tokenMissing')
            );
        }
        return () => fetchApi('/api/auth/apple/mobile', authResponse, {
            method: 'POST',
            body: {
                id_token: identityToken,
                firstName: fullName?.givenName ?? null,
                lastName: fullName?.familyName ?? null
            }
        });
    }

    explainFailure(): string {
        return i18n.t('auth.landing.appleFailed');
    }

    private async openSheet(nonce: string) {
        const { FULL_NAME, EMAIL } =
            AppleAuthentication.AppleAuthenticationScope;
        try {
            return await AppleAuthentication.signInAsync({
                requestedScopes: [FULL_NAME, EMAIL],
                nonce
            });
        } catch (err) {
            if (CANCEL_CODES.includes((err as { code?: string }).code ?? '')) {
                return null;
            }
            throw err;
        }
    }
}

export const appleSignIn = new AppleSignIn();
