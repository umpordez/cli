import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { apiUser, type ApiUser } from '../api';

const SECRETS = {
    token:   '{{PROJECT_SLUG}}.token',
    refresh: '{{PROJECT_SLUG}}.refresh_token'
} as const;

const KEYS = {
    token:           '@{{PROJECT_SLUG}}:token',
    refresh:         '@{{PROJECT_SLUG}}:refresh_token',
    user:            '@{{PROJECT_SLUG}}:user',
    lastUserId:      '@{{PROJECT_SLUG}}:last_user_id',
    onboardingDone:  '@{{PROJECT_SLUG}}:onboarding_done'
} as const;

export interface StoredSession {
    user: ApiUser | null;
    token: string | null;
    refreshToken: string | null;
    hasCompletedOnboarding: boolean;
}

async function moveToSecureStore(
    oldKey: string,
    secret: string
): Promise<string | null> {
    const stored = await SecureStore.getItemAsync(secret);
    if (stored) {
        return stored;
    }
    const old = await AsyncStorage.getItem(oldKey);
    if (old) {
        await SecureStore.setItemAsync(secret, old);
        await AsyncStorage.removeItem(oldKey);
    }
    return old;
}

export class SessionVault {
    async load(): Promise<StoredSession> {
        const [token, refreshToken, user, onboardingDone] = await Promise.all([
            moveToSecureStore(KEYS.token, SECRETS.token),
            moveToSecureStore(KEYS.refresh, SECRETS.refresh),
            AsyncStorage.getItem(KEYS.user),
            AsyncStorage.getItem(KEYS.onboardingDone)
        ]);
        return {
            user: user ? apiUser.parse(JSON.parse(user)) : null,
            token,
            refreshToken,
            hasCompletedOnboarding: onboardingDone === 'true'
        };
    }

    refreshToken(): Promise<string | null> {
        return SecureStore.getItemAsync(SECRETS.refresh);
    }

    lastUserId(): Promise<string | null> {
        return AsyncStorage.getItem(KEYS.lastUserId);
    }

    async saveSignIn(
        user: ApiUser,
        token: string,
        refreshToken?: string
    ): Promise<void> {
        await SecureStore.setItemAsync(SECRETS.token, token);
        if (refreshToken) {
            await SecureStore.setItemAsync(SECRETS.refresh, refreshToken);
        }
        await this.saveUser(user);
        await AsyncStorage.setItem(KEYS.lastUserId, user.id);
    }

    saveUser(user: ApiUser): Promise<void> {
        return AsyncStorage.setItem(KEYS.user, JSON.stringify(user));
    }

    completeOnboarding(): Promise<void> {
        return AsyncStorage.setItem(KEYS.onboardingDone, 'true');
    }

    async clear(): Promise<void> {
        await SecureStore.deleteItemAsync(SECRETS.token);
        await SecureStore.deleteItemAsync(SECRETS.refresh);
        await AsyncStorage.multiRemove(Object.values(KEYS));
    }
}
