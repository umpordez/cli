import logger from '#core/logger.js';
import BaseModel from './base-model.js';
import type { UserRow } from './rows.js';

interface Purchase {
    until: Date | null;
    provider: 'apple' | 'google';
    externalId: string;
}

type Premium = Pick<UserRow, 'is_premium' | 'premium_until'>;

export function isPremiumNow({ is_premium, premium_until }: Premium): boolean {
    return is_premium && (!premium_until || premium_until > new Date());
}

class PremiumModel extends BaseModel {
    private user(id: string) {
        return this.knex<UserRow>('users').where({ id });
    }

    async turnOn(userId: string, purchase: Partial<Purchase> = {}) {
        await this.user(userId).update({
            is_premium: true,
            premium_until: purchase.until ?? null,
            premium_provider: purchase.provider ?? null,
            premium_external_id: purchase.externalId ?? null
        });
        logger.info(
            `{premium} on user_id=${userId} `
            + `provider=${purchase.provider ?? 'none'}`
        );
        return this.context.user.findById(userId);
    }

    async turnOff(userId: string) {
        await this.user(userId).update({
            is_premium: false,
            premium_until: null,
            premium_provider: null,
            premium_external_id: null
        });
        logger.info(`{premium} off user_id=${userId}`);
        return this.context.user.findById(userId);
    }

    async statusOf(userId: string): Promise<Premium> {
        const user = await this.context.user.findById(userId);
        if (user.is_premium && !isPremiumNow(user)) {
            await this.turnOff(userId);
            return { is_premium: false, premium_until: null };
        }
        return {
            is_premium: user.is_premium,
            premium_until: user.premium_until
        };
    }
}

export default PremiumModel;
