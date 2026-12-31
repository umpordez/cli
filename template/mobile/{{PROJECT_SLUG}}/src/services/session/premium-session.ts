import type { ApiUser } from '../api';
import { isMock, Session, type SessionServices } from './session';

type FetchPremiumStatus = (
    token: string
) => Promise<{ ok: boolean; is_premium: boolean }>;

export class PremiumSession extends Session {
    constructor(
        services: SessionServices,
        private readonly fetchPremiumStatus: FetchPremiumStatus
    ) {
        super(services);
    }

    async activatePremium(updated: ApiUser): Promise<void> {
        const user = {
            ...this.getState().user, ...updated, is_premium: true
        };
        this.updateState({ user });
        await this.services.vault.saveUser(user);
    }

    async refreshPremiumStatus(): Promise<void> {
        const { token } = this.getState();
        if (!token || isMock(token)) {
            return;
        }
        const { ok, is_premium } = await this.fetchPremiumStatus(token);
        const { user } = this.getState();
        if (!ok || !user || is_premium === !!user.is_premium) {
            return;
        }
        this.updateUser({ ...user, is_premium });
    }
}
