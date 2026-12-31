import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOCALE, LOCALES, localePath } from '../i18n/index.js';
import { Visitor } from './visitor.js';

const visitor = await Visitor.arrive();
const others = LOCALES.filter(locale => locale !== DEFAULT_LOCALE);

test('language: the one of the browser, only where none was asked',
    async () => {
        for (const locale of others) {
            const guest = visitor.with({ 'Accept-Language': locale });
            const res = await guest.open('/terms?from=mail');
            assert.equal(res.status, 302, locale);
            assert.equal(
                res.headers.get('location'),
                `${localePath('/terms', locale)}?from=mail`
            );
            assert.match(res.headers.get('vary') ?? '', /Accept-Language/);

            const asked = await guest.open(localePath('/terms', locale));
            assert.equal(asked.status, 200, locale);
        }
        const unknown = visitor.with({ 'Accept-Language': 'tlh' });
        assert.equal((await unknown.open('/')).status, 200);
    });

test('language: the one picked is remembered over the browser', async () => {
    for (const picked of LOCALES) {
        const res = await visitor.open(`/privacy?lang=${picked}`);
        assert.equal(res.status, 302, picked);
        assert.equal(
            res.headers.get('location'), localePath('/privacy', picked)
        );
        const [cookie = ''] = (res.headers.get('set-cookie') ?? '').split(';');
        assert.equal(cookie, `locale=${picked}`);

        for (const browser of LOCALES) {
            const back = await visitor.with({
                Cookie: cookie, 'Accept-Language': browser
            }).open('/privacy');
            assert.equal(
                back.headers.get('location'),
                picked === DEFAULT_LOCALE
                    ? null
                    : localePath('/privacy', picked),
                `${picked} over ${browser}`
            );
        }
    }
});

test('language: one that is not here is a page that is not here', async () => {
    assert.equal((await visitor.open('/xx/privacy')).status, 404);
    const res = await visitor.open('/privacy?lang=xx');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('set-cookie'), null);
});
