import type { ApiUser, AuthResponse } from '../api';
import { Session, type SessionServices } from './session';

export const ANA: ApiUser = { id: 'ana', email: 'ana@example.com' };
export const BIA: ApiUser = { id: 'bia', email: 'bia@example.com' };

export function tokenFor(minutes: number): string {
    const exp = Math.floor(Date.now() / 1000) + minutes * 60;
    return `head.${btoa(JSON.stringify({ exp }))}.sign`;
}

export function answer(user: ApiUser, token: string): AuthResponse {
    return { ok: true, user, token, refreshToken: `after-${token}` };
}

export function refused(): Promise<never> {
    return Promise.reject(Object.assign(new Error('no'), { status: 401 }));
}

export function offline(): Promise<never> {
    return Promise.reject(new TypeError('Network request failed'));
}

export class Phone {
    user: ApiUser | null = null;
    token: string | null = null;
    refresh: string | null = null;
    lastUserId: string | null = null;
    isOnboarded = false;
    hasData = true;
    backups: string[] = [];
    paying: string | null = null;

    keep(user: ApiUser, token: string, refresh = 'refresh'): this {
        Object.assign(this, { user, token, refresh, lastUserId: user.id });
        return this;
    }

    session(server: Partial<SessionServices['api']> = {}): Session {
        return new Session(this.services(server));
    }

    services(server: Partial<SessionServices['api']> = {}): SessionServices {
        return {
            vault: this.vault(),
            api: {
                login: offline, signup: offline, me: offline,
                refresh: offline, logout: offline, forgotPassword: offline,
                ...server
            },
            db: {
                init: async () => undefined,
                setSigned: () => undefined,
                clear: async () => { this.hasData = false; }
            },
            cloud: {
                backup: async token => this.backups.push(token),
                restore: async () => true,
                forgetRestore: async () => undefined,
                isFor: user => user.id === this.paying
            },
            translate: key => key
        };
    }

    private vault(): SessionServices['vault'] {
        return {
            load: async () => ({
                user: this.user, token: this.token,
                refreshToken: this.refresh,
                hasCompletedOnboarding: this.isOnboarded
            }),
            refreshToken: async () => this.refresh,
            lastUserId: async () => this.lastUserId,
            saveSignIn: async (user, token, refresh) => {
                this.keep(user, token, refresh);
            },
            saveUser: async user => { this.user = user; },
            completeOnboarding: async () => { this.isOnboarded = true; },
            clear: async () => {
                this.user = this.token = this.refresh = null;
                this.lastUserId = null;
            }
        };
    }
}

export function until(
    session: Session,
    isReached: (session: Session) => boolean
): Promise<void> {
    return new Promise(resolve => {
        const stop = session.subscribe(() => {
            if (isReached(session)) {
                stop();
                resolve();
            }
        });
    });
}
