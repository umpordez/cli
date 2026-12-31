import { z } from 'zod';
import type { api, ApiUser, AuthResponse } from '../api';
import type { ApiError } from '../fetch-api';
import type { SessionVault, StoredSession } from './session-vault';

export type AuthResult = { success: true } | { success: false; error: string };

export interface SessionState {
    user: ApiUser | null;
    token: string | null;
    loading: boolean;
    dataVersion: number;
    hasCompletedOnboarding: boolean;
}

export interface SessionServices {
    vault: Pick<SessionVault, keyof SessionVault>;
    api: Omit<typeof api, 'appleNonce'>;
    db: {
        init: () => Promise<void>;
        setSigned: (isSigned: boolean) => void;
        clear: () => Promise<void>;
    };
    cloud: {
        backup: (token: string) => Promise<unknown>;
        restore: (token: string) => Promise<boolean>;
        forgetRestore: () => Promise<void>;
    };
    fetchPremiumStatus: (
        token: string
    ) => Promise<{ ok: boolean; is_premium: boolean }>;
    translate: (key: 'errors.network' | 'errors.signIn') => string;
}

type RefreshOutcome = 'ok' | 'invalid' | 'network';

const FIVE_MINUTES = 5 * 60 * 1000;

const tokenClaims = z.object({ exp: z.number() });

function expiresAtOf(jwt: string): number {
    const [, claims = ''] = jwt.split('.');
    try {
        const { exp } = tokenClaims.parse(
            JSON.parse(atob(claims.replaceAll('-', '+').replaceAll('_', '/')))
        );
        return exp * 1000;
    } catch (err) {
        console.warn('[auth] token cannot be read, it will be renewed:', err);
        return 0;
    }
}

function isRefusal(err: unknown): boolean {
    const { status } = err as ApiError;
    return status === 401 || status === 403;
}

function isMock(token: string): boolean {
    return token.startsWith('mock_');
}

export class Session {
    private state: SessionState = {
        user: null,
        token: null,
        loading: true,
        dataVersion: 0,
        hasCompletedOnboarding: false
    };
    private readonly watchers = new Set<() => void>();
    private refreshInFlight: Promise<RefreshOutcome> | null = null;

    constructor(private readonly services: SessionServices) {}

    getState(): SessionState {
        return this.state;
    }

    subscribe(watcher: () => void): () => void {
        this.watchers.add(watcher);
        return () => this.watchers.delete(watcher);
    }

    async open(): Promise<void> {
        try {
            await this.services.db.init();
            const stored = await this.services.vault.load();
            this.showStored(stored);
            void this.checkWithServer(stored);
        } catch (err) {
            console.warn('[auth] session not loaded:', err);
        } finally {
            this.updateState({ loading: false });
        }
    }

    signIn(email: string, password: string): Promise<AuthResult> {
        return this.authenticate(this.services.api.login(email, password));
    }

    signUp(
        email: string,
        password: string,
        name: string
    ): Promise<AuthResult> {
        return this.authenticate(
            this.services.api.signup(email, password, name)
        );
    }

    signInWithApple(
        payload: Parameters<typeof api.appleMobile>[0]
    ): Promise<AuthResult> {
        return this.authenticate(this.services.api.appleMobile(payload));
    }

    signInWithGoogleCode(code: string, verifier: string): Promise<AuthResult> {
        return this.authenticate(
            this.services.api.googleExchange(code, verifier)
        );
    }

    async forgotPassword(email: string): Promise<AuthResult> {
        try {
            await this.services.api.forgotPassword(email);
            return { success: true };
        } catch (err) {
            return this.failure(err);
        }
    }

    async signOut(): Promise<void> {
        const { token } = this.state;
        try {
            if (token) {
                await this.backupBeforeLeaving(token);
                await this.endOnServer(token);
            }
        } finally {
            await this.forgetPerson();
        }
    }

    async ensureFreshToken(): Promise<string | null> {
        const { token } = this.state;
        if (!token || expiresAtOf(token) - Date.now() > FIVE_MINUTES) {
            return token;
        }
        const refreshToken = await this.services.vault.refreshToken();
        if (!refreshToken) {
            return token;
        }
        if (await this.refresh(refreshToken) === 'invalid') {
            await this.forgetPerson();
        }
        return this.state.token;
    }

    async activatePremium(updated: ApiUser): Promise<void> {
        const user = { ...this.state.user, ...updated, is_premium: true };
        this.updateState({ user });
        await this.services.vault.saveUser(user);
    }

    async refreshPremiumStatus(): Promise<void> {
        const { token } = this.state;
        if (!token || isMock(token)) {
            return;
        }
        const { ok, is_premium } =
            await this.services.fetchPremiumStatus(token);
        const { user } = this.state;
        if (!ok || !user || is_premium === !!user.is_premium) {
            return;
        }
        this.updateUser({ ...user, is_premium });
    }

    async completeOnboarding(): Promise<void> {
        await this.services.vault.completeOnboarding();
        this.updateState({ hasCompletedOnboarding: true });
    }

    bumpDataVersion(): void {
        this.updateState({ dataVersion: this.state.dataVersion + 1 });
    }

    private updateState(changes: Partial<SessionState>): void {
        this.state = { ...this.state, ...changes };
        for (const watcher of this.watchers) {
            watcher();
        }
    }

    private showStored(stored: StoredSession): void {
        const { user, token, hasCompletedOnboarding } = stored;
        this.updateState({ hasCompletedOnboarding });
        if (user) {
            this.services.db.setSigned(true);
            this.updateState({ user, token });
        }
    }

    private updateUser(user: ApiUser): void {
        this.updateState({ user });
        this.services.vault.saveUser(user).catch(err => {
            console.warn('[auth] user not saved:', err);
        });
    }

    private async checkWithServer(stored: StoredSession): Promise<void> {
        const { token, refreshToken } = stored;
        if (!token && !refreshToken) {
            return;
        }
        try {
            if (token && await this.isTokenAccepted(token)) {
                return;
            }
            if (!refreshToken
                || await this.refresh(refreshToken) === 'invalid') {
                await this.forgetPerson();
            }
        } catch (err) {
            console.warn('[auth] session not checked:', err);
        }
    }

    private async isTokenAccepted(token: string): Promise<boolean> {
        try {
            const { ok, user } = await this.services.api.me(token);
            if (!ok || !user) {
                return false;
            }
            this.updateUser(user);
            return true;
        } catch (err) {
            return !isRefusal(err);
        }
    }

    private refresh(refreshToken: string): Promise<RefreshOutcome> {
        this.refreshInFlight ??= this.requestNewTokens(refreshToken)
            .finally(() => {
                this.refreshInFlight = null;
            });
        return this.refreshInFlight;
    }

    private async requestNewTokens(
        refreshToken: string
    ): Promise<RefreshOutcome> {
        try {
            const data = await this.services.api.refresh(refreshToken);
            if (!data.ok || !data.token || !data.user) {
                return 'invalid';
            }
            await this.saveSignIn(data.user, data.token, data.refreshToken);
            return 'ok';
        } catch (err) {
            return isRefusal(err) ? 'invalid' : 'network';
        }
    }

    private async authenticate(
        request: Promise<AuthResponse>
    ): Promise<AuthResult> {
        try {
            const { ok, user, token, refreshToken, message } = await request;
            if (!ok || !user || !token) {
                return {
                    success: false,
                    error: message ?? this.services.translate('errors.signIn')
                };
            }
            await this.services.cloud.forgetRestore();
            await this.saveSignIn(user, token, refreshToken);
            if (user.is_premium && !isMock(token)) {
                void this.restoreBackup(token);
            }
            return { success: true };
        } catch (err) {
            return this.failure(err);
        }
    }

    private failure(err: unknown): AuthResult {
        const { status, message } = err as ApiError;
        return {
            success: false,
            error: status ? message : this.services.translate('errors.network')
        };
    }

    private async saveSignIn(
        user: ApiUser,
        token: string,
        refreshToken?: string
    ): Promise<void> {
        const { vault, db } = this.services;
        const lastUserId = await vault.lastUserId();
        if (lastUserId && lastUserId !== user.id) {
            await db.clear();
        }
        db.setSigned(true);
        try {
            await db.init();
        } catch (err) {
            console.warn('[auth] database not opened:', err);
        }
        await vault.saveSignIn(user, token, refreshToken);
        this.updateState({ user, token });
    }

    private async restoreBackup(token: string): Promise<void> {
        try {
            if (await this.services.cloud.restore(token)) {
                this.bumpDataVersion();
            }
        } catch (err) {
            console.warn('[auth] backup not restored:', err);
        }
    }

    private async backupBeforeLeaving(token: string): Promise<void> {
        if (!this.state.user?.is_premium || isMock(token)) {
            return;
        }
        try {
            const fresh = await this.ensureFreshToken();
            if (fresh) {
                await this.services.cloud.backup(fresh);
            }
        } catch (err) {
            console.warn('[auth] no backup on sign out:', err);
        }
    }

    private async endOnServer(before: string): Promise<void> {
        const refreshToken = await this.services.vault.refreshToken();
        this.services.api.logout(this.state.token ?? before, refreshToken)
            .catch(err => {
                console.warn('[auth] logout request failed:', err);
            });
    }

    private async forgetPerson(): Promise<void> {
        const { db, cloud, vault } = this.services;
        db.setSigned(false);
        await cloud.forgetRestore();
        try {
            await db.clear();
        } catch (err) {
            console.warn('[auth] data not cleared:', err);
        }
        await vault.clear();
        this.updateState({
            user: null, token: null, hasCompletedOnboarding: false
        });
    }
}
