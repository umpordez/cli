/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ApiUser, AuthResponse } from '../api';
import { Session, type SessionServices } from './session';

const ANA: ApiUser = { id: 'ana', email: 'ana@example.com' };
const BIA: ApiUser = { id: 'bia', email: 'bia@example.com' };

function tokenFor(minutes: number): string {
    const exp = Math.floor(Date.now() / 1000) + minutes * 60;
    return `head.${btoa(JSON.stringify({ exp }))}.sign`;
}

function answer(user: ApiUser, token: string): AuthResponse {
    return { ok: true, user, token, refreshToken: `after-${token}` };
}

function refused(): Promise<never> {
    return Promise.reject(Object.assign(new Error('no'), { status: 401 }));
}

function offline(): Promise<never> {
    return Promise.reject(new TypeError('Network request failed'));
}

class Phone {
    user: ApiUser | null = null;
    token: string | null = null;
    refresh: string | null = null;
    lastUserId: string | null = null;
    isOnboarded = false;
    hasData = true;
    backups: string[] = [];

    keep(user: ApiUser, token: string, refresh = 'refresh'): this {
        Object.assign(this, { user, token, refresh, lastUserId: user.id });
        return this;
    }

    session(server: Partial<SessionServices['api']> = {}): Session {
        return new Session({
            vault: this.vault(),
            api: {
                login: offline, signup: offline, me: offline,
                refresh: offline, logout: offline, forgotPassword: offline,
                googleExchange: offline, appleMobile: offline, ...server
            },
            db: {
                init: async () => undefined,
                setSigned: () => undefined,
                clear: async () => { this.hasData = false; }
            },
            cloud: {
                backup: async token => this.backups.push(token),
                restore: async () => true,
                forgetRestore: async () => undefined
            },
            fetchPremiumStatus: async () => ({ ok: true, is_premium: true }),
            translate: key => key
        });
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

function until(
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

describe('session', () => {
    it('opens with who was signed in, even offline', async () => {
        const phone = new Phone().keep(ANA, tokenFor(60));
        const session = phone.session();
        await session.open();
        await new Promise(setImmediate);
        assert.deepEqual(session.getState().user, ANA);
        assert.equal(session.getState().loading, false);
        assert.equal(phone.hasData, true);
    });

    it('leaves when the server refuses both tokens', async () => {
        const phone = new Phone().keep(ANA, tokenFor(60));
        const session = phone.session({ me: refused, refresh: refused });
        const left = until(session, s => !s.getState().loading
            && !s.getState().user);
        await session.open();
        await left;
        assert.equal(phone.token, null);
        assert.equal(phone.hasData, false);
    });

    it('a token about to end is renewed once, whoever asks', async () => {
        const fresh = tokenFor(60);
        const phone = new Phone().keep(ANA, tokenFor(1));
        const used: string[] = [];
        const session = phone.session({
            refresh: async refresh => {
                used.push(refresh);
                return answer(ANA, fresh);
            }
        });
        await session.open();
        assert.deepEqual(
            await Promise.all([
                session.ensureFreshToken(), session.ensureFreshToken()
            ]),
            [fresh, fresh]
        );
        assert.deepEqual(used, ['refresh']);
        assert.equal(await session.ensureFreshToken(), fresh);
        assert.equal(used.length, 1);
    });

    it('no network keeps the old token, a refusal ends it', async () => {
        const old = tokenFor(1);
        const away = new Phone().keep(ANA, old).session();
        await away.open();
        assert.equal(await away.ensureFreshToken(), old);

        const out = new Phone().keep(ANA, old).session({ refresh: refused });
        await out.open();
        assert.equal(await out.ensureFreshToken(), null);
        assert.equal(out.getState().user, null);
    });

    it('another person does not find the data of the last one', async () => {
        for (const [person, isKept] of [[ANA, true], [BIA, false]] as const) {
            const phone = new Phone();
            phone.lastUserId = ANA.id;
            const session = phone.session({
                login: async () => answer(person, tokenFor(60))
            });
            assert.deepEqual(
                await session.signIn(person.email, 'secret'),
                { success: true }
            );
            assert.deepEqual(session.getState().user, person);
            assert.equal(phone.hasData, isKept, person.id);
        }
    });

    it('a premium person gets the backup when signing in', async () => {
        const session = new Phone().session({
            login: async () => answer(
                { ...ANA, is_premium: true }, tokenFor(60)
            )
        });
        const restored = until(session, s => s.getState().dataVersion === 1);
        await session.signIn(ANA.email, 'secret');
        await restored;
    });

    it('signing out saves a backup of who is premium, then clears',
        async () => {
            for (const is_premium of [true, false]) {
                const token = tokenFor(60);
                const phone = new Phone().keep({ ...ANA, is_premium }, token);
                const session = phone.session();
                await session.open();
                await session.signOut();
                assert.deepEqual(phone.backups, is_premium ? [token] : []);
                assert.equal(session.getState().user, null);
                assert.equal(phone.token, null);
                assert.equal(phone.hasData, false);
            }
        });

    it('says why it did not sign in', async () => {
        const session = new Phone().session({ signup: refused });
        assert.deepEqual(
            await session.signIn('a', 'b'),
            { success: false, error: 'errors.network' }
        );
        assert.deepEqual(
            await session.signUp('a', 'b', 'c'),
            { success: false, error: 'no' }
        );
    });
});
