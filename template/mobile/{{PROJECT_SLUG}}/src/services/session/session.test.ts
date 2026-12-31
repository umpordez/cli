/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
    ANA,
    answer,
    BIA,
    Phone,
    refused,
    tokenFor,
    until
} from './fake-phone';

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

    it('who has a backup gets it when signing in', async () => {
        const phone = new Phone();
        phone.paying = ANA.id;
        const session = phone.session({
            login: async () => answer(ANA, tokenFor(60))
        });
        const restored = until(session, s => s.getState().dataVersion === 1);
        await session.signIn(ANA.email, 'secret');
        await restored;
    });

    it('signing out saves a backup of who has one, then clears',
        async () => {
            for (const paying of [ANA.id, null]) {
                const token = tokenFor(60);
                const phone = new Phone().keep(ANA, token);
                phone.paying = paying;
                const session = phone.session();
                await session.open();
                await session.signOut();
                assert.deepEqual(phone.backups, paying ? [token] : []);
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
