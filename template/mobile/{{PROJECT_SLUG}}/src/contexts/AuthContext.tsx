import {
    createContext,
    useState,
    useContext,
    useEffect,
    type ReactNode
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import i18n from '../i18n';
import { z } from 'zod';
import {
    api,
    apiUser,
    type ApiUser,
    type AuthResponse
} from '../services/api';
import type { ApiError } from '../services/fetch-api';
import {
    initDb,
    setDbSigned,
    clearUserData
} from '../services/db';
import { restoreFromCloud, backupToCloud } from '../services/backup';
import { fetchPremiumStatus } from '../services/iap';

const SECRETS = {
    token:   '{{PROJECT_SLUG}}.token',
    refresh: '{{PROJECT_SLUG}}.refresh_token'
} as const;

const KEYS = {
    token:           '@{{PROJECT_SLUG}}:token',
    refresh:         '@{{PROJECT_SLUG}}:refresh_token',
    user:            '@{{PROJECT_SLUG}}:user',
    lastUserId:      '@{{PROJECT_SLUG}}:last_user_id',
    onboardingDone:  '@{{PROJECT_SLUG}}:onboarding_done',
    onboardingData:  '@{{PROJECT_SLUG}}:onboarding_data'
} as const;

type AuthResult = { success: true } | { success: false; error: string };

interface AuthContextValue {
    signed: boolean;
    user: ApiUser | null;
    token: string | null;
    loading: boolean;
    isPremium: boolean;
    dataVersion: number;
    hasCompletedOnboarding: boolean;
    bumpDataVersion: () => void;
    signIn: (email: string, password: string) => Promise<AuthResult>;
    signUp: (
        email: string,
        password: string,
        name: string
    ) => Promise<AuthResult>;
    forgotPassword: (email: string) => Promise<AuthResult>;
    signOut: () => Promise<void>;
    ensureFreshToken: () => Promise<string | null>;
    signInWithGoogleCode: (
        code: string,
        verifier: string
    ) => Promise<AuthResult>;
    signInWithApple: (payload: {
        id_token: string;
        firstName?: string | null;
        lastName?: string | null;
    }) => Promise<AuthResult>;
    activatePremium: (updatedUser: ApiUser) => Promise<void>;
    refreshPremiumStatus: () => Promise<void>;
    completeOnboarding: (data?: Record<string, unknown>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let _refreshInFlight: Promise<RefreshOutcome> | null = null;

const FIVE_MINUTES = 5 * 60 * 1000;

const tokenClaims = z.object({ exp: z.number() });

function expiresAtOf(jwt: string): number {
    const [, claims = ''] = jwt.split('.');
    try {
        const { exp } = tokenClaims.parse(
            JSON.parse(atob(claims.replace(/-/g, '+').replace(/_/g, '/')))
        );
        return exp * 1000;
    } catch (err) {
        console.warn('[auth] token cannot be read, it will be renewed:', err);
        return 0;
    }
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

type RefreshOutcome = 'ok' | 'invalid' | 'network';

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser]               = useState<ApiUser | null>(null);
    const [token, setToken]             = useState<string | null>(null);
    const [loading, setLoading]         = useState<boolean>(true);
    const [dataVersion, setDataVersion] = useState<number>(0);
    const [hasCompletedOnboarding, setHasCompletedOnboarding] =
        useState<boolean>(false);

    useEffect(() => {
        void loadStorage();
    }, []);

    async function loadStorage() {
        try {
            await initDb();

            const [
                storedToken,
                storedRefresh,
                storedUser,
                onboardingDone
            ] = await Promise.all([
                moveToSecureStore(KEYS.token, SECRETS.token),
                moveToSecureStore(KEYS.refresh, SECRETS.refresh),
                AsyncStorage.getItem(KEYS.user),
                AsyncStorage.getItem(KEYS.onboardingDone)
            ]);

            if (onboardingDone === 'true') {
                setHasCompletedOnboarding(true);
            }

            if (storedUser) {
                setUser(apiUser.parse(JSON.parse(storedUser)));
                if (storedToken) {
                    setToken(storedToken);
                }
                setDbSigned(true);
            }

            if (!storedToken && !storedRefresh) {
                return;
            }

            void refreshSessionInBackground(storedToken, storedRefresh);
        } catch (err) {
            console.warn('[auth] loadStorage error:', err);
        } finally {
            setLoading(false);
        }
    }

    async function refreshSessionInBackground(
        storedToken: string | null,
        storedRefresh: string | null
    ) {
        if (!storedToken) {
            if (storedRefresh) {
                const result = await doRefresh(storedRefresh);
                if (result === 'invalid') {
                    await clearAuth();
                }
            }
            return;
        }

        let invalid = false;
        try {
            const res = await api.me(storedToken);
            if (res.ok && res.user) {
                applyServerUser(res.user);
                return;
            }
            invalid = true;
        } catch (err) {
            const status = (err as { status?: number }).status;
            if (status === 401 || status === 403) {
                invalid = true;
            } else {
                return;
            }
        }

        if (!invalid) {
            return;
        }

        if (storedRefresh) {
            const result = await doRefresh(storedRefresh);
            if (result === 'invalid') {
                await clearAuth();
            }
        } else {
            await clearAuth();
        }
    }

    function applyServerUser(userData: ApiUser) {
        setUser(userData);
        AsyncStorage
            .setItem(KEYS.user, JSON.stringify(userData))
            .catch(err => console.warn('[auth] user not saved:', err));
    }

    async function doRefresh(refreshToken: string): Promise<RefreshOutcome> {
        if (_refreshInFlight) {
            return _refreshInFlight;
        }
        _refreshInFlight = (async () => {
            try {
                const data = await api.refresh(refreshToken);
                if (!data.ok || !data.token || !data.user) {
                    return 'invalid';
                }
                await persistAuth(data.user, data.token, data.refreshToken);
                return 'ok';
            } catch (err) {
                const status = (err as { status?: number }).status;
                if (status === 401 || status === 403) {
                    return 'invalid';
                }
                return 'network';
            } finally {
                _refreshInFlight = null;
            }
        })();
        return _refreshInFlight;
    }

    async function persistAuth(
        userData: ApiUser,
        userToken: string,
        userRefreshToken?: string | null
    ) {
        const prevUserId = await AsyncStorage.getItem(KEYS.lastUserId);
        const nextUserId = userData.id ? String(userData.id) : null;
        if (prevUserId && nextUserId && prevUserId !== nextUserId) {
            await clearUserData();
        }

        setDbSigned(true);
        try {
            await initDb();
        } catch (err) {
            console.warn('[auth] initDb after persist error:', err);
        }

        await SecureStore.setItemAsync(SECRETS.token, userToken);
        if (userRefreshToken) {
            await SecureStore.setItemAsync(SECRETS.refresh, userRefreshToken);
        }

        const items: [string, string][] = [
            [KEYS.user, JSON.stringify(userData)]
        ];
        if (nextUserId) {
            items.push([KEYS.lastUserId, nextUserId]);
        }
        await AsyncStorage.multiSet(items);

        setToken(userToken);
        setUser(userData);

        if (userData.is_premium && !userToken.startsWith('mock_')) {
            restoreFromCloud(userToken)
                .then((res) => {
                    if (res) {
                        setDataVersion(v => v + 1);
                    }
                })
                .catch(err => {
                    console.warn(
                        '[auth] backup restore failed:',
                        (err as Error).message
                    );
                });
        }
    }

    async function clearAuth() {
        setDbSigned(false);
        try {
            await clearUserData();
        } catch (err) {
            console.warn('[auth] clearUserData error:', err);
        }
        await SecureStore.deleteItemAsync(SECRETS.token);
        await SecureStore.deleteItemAsync(SECRETS.refresh);
        await AsyncStorage.multiRemove([
            KEYS.token,
            KEYS.refresh,
            KEYS.user,
            KEYS.lastUserId,
            KEYS.onboardingDone,
            KEYS.onboardingData
        ]);
        setToken(null);
        setUser(null);
        setHasCompletedOnboarding(false);
    }

    function failure(err: unknown): AuthResult {
        const { status, message } = err as ApiError;
        return {
            success: false,
            error: status ? message : i18n.t('errors.network')
        };
    }

    async function authenticate(
        request: Promise<AuthResponse>
    ): Promise<AuthResult> {
        try {
            const data = await request;
            if (!data.ok || !data.user || !data.token) {
                return {
                    success: false,
                    error: data.message ?? i18n.t('errors.signIn')
                };
            }
            await persistAuth(data.user, data.token, data.refreshToken);
            return { success: true };
        } catch (err) {
            return failure(err);
        }
    }

    function signIn(email: string, password: string) {
        return authenticate(api.login(email, password));
    }

    function signUp(email: string, password: string, name: string) {
        return authenticate(api.signup(email, password, name));
    }

    function signInWithApple(
        payload: Parameters<typeof api.appleMobile>[0]
    ) {
        return authenticate(api.appleMobile(payload));
    }

    async function forgotPassword(email: string): Promise<AuthResult> {
        try {
            await api.forgotPassword(email);
            return { success: true };
        } catch (err) {
            return failure(err);
        }
    }

    function signInWithGoogleCode(code: string, verifier: string) {
        return authenticate(api.googleExchange(code, verifier));
    }

    async function signOut(): Promise<void> {
        try {
            if (token) {
                if (user?.is_premium && !token.startsWith('mock_')) {
                    try {
                        const fresh = await ensureFreshToken();
                        if (fresh) {
                            await backupToCloud(fresh);
                        }
                    } catch (err) {
                        console.warn(
                            '[auth] backup on logout failed:',
                            (err as Error).message
                        );
                    }
                }
                const refresh = await SecureStore.getItemAsync(SECRETS.refresh);
                api.logout(token, refresh).catch(err => {
                    console.warn('[auth] logout request failed:', err);
                });
            }
        } finally {
            await clearAuth();
        }
    }

    async function ensureFreshToken(): Promise<string | null> {
        const current = token;
        if (!current) {
            return null;
        }

        if (expiresAtOf(current) - Date.now() > FIVE_MINUTES) {
            return current;
        }

        const stored = await SecureStore.getItemAsync(SECRETS.refresh);
        if (!stored) {
            return current;
        }
        const result = await doRefresh(stored);
        if (result === 'invalid') {
            await clearAuth();
            return null;
        }
        const fresh = await SecureStore.getItemAsync(SECRETS.token);
        return fresh ?? current;
    }

    function bumpDataVersion() {
        setDataVersion(v => v + 1);
    }

    async function completeOnboarding(
        data?: Record<string, unknown>
    ): Promise<void> {
        const items: [string, string][] = [
            [KEYS.onboardingDone, 'true']
        ];
        if (data) {
            items.push([KEYS.onboardingData, JSON.stringify(data)]);
        }
        await AsyncStorage.multiSet(items);
        setHasCompletedOnboarding(true);
    }

    async function activatePremium(updatedUser: ApiUser): Promise<void> {
        const merged: ApiUser = {
            ...(user ?? {}),
            ...updatedUser,
            is_premium: true
        };
        setUser(merged);
        await AsyncStorage.setItem(KEYS.user, JSON.stringify(merged));
    }

    async function refreshPremiumStatus(): Promise<void> {
        if (!token || token.startsWith('mock_')) {
            return;
        }
        const res = await fetchPremiumStatus(token);
        if (!res.ok) {
            return;
        }
        const next = !!res.is_premium;
        if (next === !!user?.is_premium) {
            return;
        }
        const merged: ApiUser = {
            ...(user ?? { id: '', email: '' } as ApiUser),
            is_premium: next
        };
        setUser(merged);
        AsyncStorage
            .setItem(KEYS.user, JSON.stringify(merged))
            .catch(() => {  });
    }

    return (
        <AuthContext.Provider value={{
            signed: !!user,
            user,
            token,
            loading,
            isPremium: !!user?.is_premium,
            dataVersion,
            bumpDataVersion,
            signIn,
            signUp,
            signOut,
            forgotPassword,
            ensureFreshToken,
            signInWithGoogleCode,
            signInWithApple,
            activatePremium,
            refreshPremiumStatus,
            hasCompletedOnboarding,
            completeOnboarding
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return ctx;
}

export default AuthContext;
