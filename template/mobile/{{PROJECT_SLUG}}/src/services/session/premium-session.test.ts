/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ANA, Phone, tokenFor } from './fake-phone';
import { PremiumSession } from './premium-session';

async function openWith(phone: Phone, status: {
    ok: boolean;
    is_premium: boolean;
}): Promise<PremiumSession> {
    const session = new PremiumSession(phone.services(), async () => status);
    await session.open();
    return session;
}

describe('premium session', () => {
    it('follows what the server says, and keeps it on the phone', async () => {
        const phone = new Phone().keep(ANA, tokenFor(60));
        const session = await openWith(phone, { ok: true, is_premium: true });
        await session.refreshPremiumStatus();
        assert.equal(session.getState().user?.is_premium, true);
        assert.equal(phone.user?.is_premium, true);
    });

    it('an answer that failed takes nothing from who paid', async () => {
        const paying = { ...ANA, is_premium: true };
        const phone = new Phone().keep(paying, tokenFor(60));
        const session = await openWith(phone, { ok: false, is_premium: false });
        await session.refreshPremiumStatus();
        assert.equal(session.getState().user?.is_premium, true);
    });

    it('a purchase unlocks at once', async () => {
        const phone = new Phone().keep(ANA, tokenFor(60));
        const session = await openWith(phone, { ok: false, is_premium: false });
        await session.activatePremium({ ...ANA, name: 'Ana' });
        assert.deepEqual(
            phone.user, { ...ANA, name: 'Ana', is_premium: true }
        );
    });
});
