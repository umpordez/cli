import React, {
    createContext,
    useState,
    useContext,
    useEffect,
    ReactNode
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiUser } from '../services/api';

// AsyncStorage key namespace — all auth-scoped keys live under this prefix so
// `clearAuth` can list-and-remove without missing one.
const KEYS = {
    token:       '@{{PROJECT_SLUG}}:token',
    refresh:     '@{{PROJECT_SLUG}}:refresh_token',
    user:        '@{{PROJECT_SLUG}}:user',
    lastUserId:  '@{{PROJECT_SLUG}}:last_user_id'
} as const;

type AuthResult = { success: true } | { success: false; error: string };

interface AuthContextValue {
    signed: boolean;
    user: ApiUser | null;
    token: string | null;
    loading: boolean;
    dataVersion: number;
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
    continueWithToken: (
        jwt: string,
        refreshToken?: string | null
    ) => Promise<AuthResult>;
    signInWithApple: (payload: {
        id_token: string;
        firstName?: string | null;
        lastName?: string | null;
    }) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Single-flight guard for refresh token rotation.
// Refresh tokens are rotated server-side on every successful refresh: the old
// RT is deleted. If two callers raced with the same RT, the second would hit
// the server with a now-deleted token, get 401, and we'd clearAuth → false
// logout. This guard makes concurrent callers share one in-flight Promise so
// only one request actually hits /api/auth/refresh.
let _refreshInFlight: Promise<RefreshOutcome> | null = null;

type RefreshOutcome = 'ok' | 'invalid' | 'network';

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser]               = useState<ApiUser | null>(null);
    const [token, setToken]             = useState<string | null>(null);
    const [loading, setLoading]         = useState<boolean>(true);
    const [dataVersion, setDataVersion] = useState<number>(0);

    useEffect(() => {
        loadStorage();
    }, []);

    async function loadStorage() {
        try {
            const [storedToken, storedRefresh, storedUser] = await Promise.all([
                AsyncStorage.getItem(KEYS.token),
                AsyncStorage.getItem(KEYS.refresh),
                AsyncStorage.getItem(KEYS.user)
            ]);

            // Restore cached session immediately so the UI doesn't flash to
            // the auth stack on every cold start.
            if (storedUser) {
                setUser(JSON.parse(storedUser) as ApiUser);
                if (storedToken) {
                    setToken(storedToken);
                }
            }

            if (!storedToken && !storedRefresh) {
                return;
            }

            // Background-refresh against the server: if it confirms the token
            // is invalid AND we have a refresh token, rotate; otherwise keep
            // the cached session alive (network errors shouldn't log users
            // out).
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
            // No access token but maybe a refresh token — try rotating.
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
                // Network / 5xx — keep cached session, don't log the user out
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
            .catch(() => { /* persistence is best-effort */ });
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
        // If the incoming user differs from the last account that signed in
        // on this device, the offline DB layer (Phase 2) will clear
        // user-scoped data — same hook point lives here for now as a no-op.
        const prevUserId = await AsyncStorage.getItem(KEYS.lastUserId);
        const nextUserId = userData?.id != null ? String(userData.id) : null;
        if (prevUserId && nextUserId && prevUserId !== nextUserId) {
            // hook point: clear user-scoped local data here when offline DB
            // ships in Phase 2.
        }

        const items: [string, string][] = [
            [KEYS.token, userToken],
            [KEYS.user,  JSON.stringify(userData)]
        ];
        if (userRefreshToken) {
            items.push([KEYS.refresh, userRefreshToken]);
        }
        if (nextUserId) {
            items.push([KEYS.lastUserId, nextUserId]);
        }
        await AsyncStorage.multiSet(items);

        setToken(userToken);
        setUser(userData);
    }

    async function clearAuth() {
        await AsyncStorage.multiRemove([
            KEYS.token,
            KEYS.refresh,
            KEYS.user,
            KEYS.lastUserId
        ]);
        setToken(null);
        setUser(null);
    }

    // ── Sign in / out ─────────────────────────────────────────────────────

    async function signIn(
        email: string,
        password: string
    ): Promise<AuthResult> {
        try {
            const data = await api.login(email, password);
            if (!data.ok || !data.user || !data.token) {
                return {
                    success: false,
                    error: data.message ?? 'Credenciais inválidas.'
                };
            }
            await persistAuth(data.user, data.token, data.refreshToken);
            return { success: true };
        } catch (err) {
            const status = (err as { status?: number }).status;
            if (status === 401 || status === 403) {
                return { success: false, error: 'Credenciais inválidas.' };
            }
            return {
                success: false,
                error: 'Erro de conexão. Verifique sua internet.'
            };
        }
    }

    async function signUp(
        email: string,
        password: string,
        name: string
    ): Promise<AuthResult> {
        try {
            const data = await api.signup(email, password, name);
            if (!data.ok || !data.user || !data.token) {
                return {
                    success: false,
                    error: data.message ?? 'Erro ao criar conta.'
                };
            }
            await persistAuth(data.user, data.token, data.refreshToken);
            return { success: true };
        } catch (err) {
            return {
                success: false,
                error:
                    (err as Error).message
                    ?? 'Erro de conexão. Verifique sua internet.'
            };
        }
    }

    async function forgotPassword(email: string): Promise<AuthResult> {
        try {
            const data = await api.forgotPassword(email);
            if (!data.ok) {
                return {
                    success: false,
                    error: data.message ?? 'Erro ao enviar email.'
                };
            }
            return { success: true };
        } catch (err) {
            return {
                success: false,
                error:
                    (err as Error).message
                    ?? 'Erro de conexão. Verifique sua internet.'
            };
        }
    }

    /**
     * Accept a token + (optional) refresh token from an external auth flow
     * (Google web-OAuth, deep link, etc.) and hydrate the session.
     * The token is verified by hitting /api/auth — same path as cold-start.
     */
    async function continueWithToken(
        jwt: string,
        refreshToken?: string | null
    ): Promise<AuthResult> {
        try {
            const data = await api.me(jwt);
            if (!data.ok || !data.user) {
                return { success: false, error: 'Token inválido.' };
            }
            await persistAuth(data.user, jwt, refreshToken ?? null);
            return { success: true };
        } catch (err) {
            return {
                success: false,
                error:
                    (err as Error).message
                    ?? 'Erro de conexão. Verifique sua internet.'
            };
        }
    }

    async function signInWithApple(payload: {
        id_token: string;
        firstName?: string | null;
        lastName?: string | null;
    }): Promise<AuthResult> {
        try {
            const data = await api.appleMobile(payload);
            if (!data.ok || !data.user || !data.token) {
                return {
                    success: false,
                    error: data.message ?? 'Falha ao entrar com Apple.'
                };
            }
            await persistAuth(data.user, data.token, data.refreshToken);
            return { success: true };
        } catch (err) {
            return {
                success: false,
                error:
                    (err as Error).message
                    ?? 'Erro de conexão. Verifique sua internet.'
            };
        }
    }

    async function signOut(): Promise<void> {
        try {
            if (token) {
                const refresh = await AsyncStorage.getItem(KEYS.refresh);
                api.logout(token, refresh).catch(err => {
                    console.warn('[auth] logout request failed:', err);
                });
            }
        } finally {
            await clearAuth();
        }
    }

    // ── Token freshness ───────────────────────────────────────────────────

    /**
     * Returns a valid access token, refreshing proactively if it expires
     * within 5 minutes. Use this before any authenticated API call instead
     * of reading `token` directly. Returns null if no session.
     */
    async function ensureFreshToken(): Promise<string | null> {
        const current = token;
        if (!current) {
            return null;
        }

        try {
            const parts = current.split('.');
            if (parts.length === 3) {
                const payload = JSON.parse(atob(parts[1])) as { exp?: number };
                const expiresAt = (payload.exp ?? 0) * 1000;
                const fiveMinutes = 5 * 60 * 1000;
                if (expiresAt - Date.now() > fiveMinutes) {
                    return current;
                }
            }
        } catch {
            // Couldn't decode — fall through to refresh.
        }

        const stored = await AsyncStorage.getItem(KEYS.refresh);
        if (!stored) {
            return current;
        }
        const result = await doRefresh(stored);
        if (result === 'invalid') {
            await clearAuth();
            return null;
        }
        const fresh = await AsyncStorage.getItem(KEYS.token);
        return fresh ?? current;
    }

    function bumpDataVersion() {
        setDataVersion(v => v + 1);
    }

    return (
        <AuthContext.Provider value={{
            signed: !!user,
            user,
            token,
            loading,
            dataVersion,
            bumpDataVersion,
            signIn,
            signUp,
            signOut,
            forgotPassword,
            ensureFreshToken,
            continueWithToken,
            signInWithApple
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
