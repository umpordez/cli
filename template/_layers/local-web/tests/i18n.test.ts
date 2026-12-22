import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    DEFAULT_LOCALE, LOCALES, matchLocale, resources
} from '../web/src/i18n/locales/index.js';

/** Every text by its path: "items.title". */
function flat(node: object, path = ''): [string, string][] {
    return Object.entries(node).flatMap(([key, value]) =>
        typeof value === 'string'
            ? [[`${path}${key}`, value] as [string, string]]
            : flat(value as object, `${path}${key}.`));
}

const names = (text: string) =>
    [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, name]) => name).sort();

// That no text is missing is for tsc: see Messages. This is for what
// goes inside them.
const first = new Map(flat(resources[DEFAULT_LOCALE].translation));

for (const locale of LOCALES) {
    test(`i18n: ${locale} fills the same blanks as ${DEFAULT_LOCALE}`, () => {
        const texts = flat(resources[locale].translation);
        assert.equal(texts.length, first.size);
        for (const [path, text] of texts) {
            assert.ok(text.trim(), path);
            assert.deepEqual(names(text), names(first.get(path)!), path);
        }
    });
}

test('i18n: the language of the browser, or the first one', () => {
    for (const locale of LOCALES) {
        assert.equal(matchLocale(locale.toLowerCase()), locale);
        const [language] = locale.split('-');
        assert.equal(matchLocale(`${language}-ZZ`).split('-')[0], language);
    }
    assert.equal(matchLocale('tlh-KX'), DEFAULT_LOCALE);
    assert.equal(matchLocale(null), DEFAULT_LOCALE);
});
