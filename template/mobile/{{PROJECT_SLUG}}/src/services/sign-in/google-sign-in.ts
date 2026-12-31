import * as WebBrowser from 'expo-web-browser';
import config from '@/config';
import i18n from '@/i18n';
import { authResponse } from '../api';
import { fetchApi } from '../fetch-api';
import {
    BaseSignIn,
    SignInRefused,
    type SignInRequest
} from './base-sign-in';
import { newPkce } from './pkce';

class GoogleSignIn extends BaseSignIn {
    readonly name = 'google';

    async askPerson(): Promise<SignInRequest | null> {
        const { challenge, verifier } = await newPkce();
        const result = await WebBrowser.openAuthSessionAsync(
            `${config.baseApiUrl}/api/auth/google/app?challenge=${challenge}`,
            `${config.scheme}://`
        );
        if (result.type !== 'success' || !result.url) {
            return null;
        }

        const { searchParams } = new URL(result.url);
        const code = searchParams.get('code');
        if (!code) {
            throw new SignInRefused(
                searchParams.get('error')
                    ?? i18n.t('auth.landing.tokenMissing')
            );
        }
        return () => fetchApi('/api/auth/google/exchange', authResponse, {
            method: 'POST',
            body: { code, verifier }
        });
    }

    explainFailure(): string {
        return i18n.t('auth.landing.googleFailed');
    }
}

export const googleSignIn = new GoogleSignIn();
