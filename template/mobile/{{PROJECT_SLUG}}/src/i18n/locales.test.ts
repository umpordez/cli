/// <reference types="node" />
// Every language has the same keys as the default one and keeps the
// same {{placeholders}} in each text, so no screen shows a raw key or
// loses a number. Plural forms (_one, _other, ...) count as one key:
// languages may need different plural forms.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_LOCALE, resources } from './locales';

type Tree = { [key: string]: string | Tree };

const PLURAL = /_(zero|one|two|few|many|other)$/;

/** Flat map: 'home.plan.cards' → placeholders of every plural form. */
function flatten(tree: Tree, prefix = '', out = new Map<string, string>()) {
    for (const [key, value] of Object.entries(tree)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') {
            const base = path.replace(PLURAL, '');
            const names = new Set(
                (out.get(base) ?? '').split(',').filter(Boolean)
            );
            for (const match of value.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) {
                names.add(match[1]);
            }
            // i18next fills {{count}} on every plural form, so a form
            // without it ("once") is fine.
            if (PLURAL.test(path)) {
                names.delete('count');
            }
            out.set(base, [...names].sort().join(','));
        } else {
            flatten(value, path, out);
        }
    }
    return out;
}

const languages = Object.entries(resources).map(([code, r]) => ({
    code,
    keys: flatten(r.translation as unknown as Tree)
}));
const reference = languages.find(l => l.code === DEFAULT_LOCALE);
assert.ok(reference, `no texts for ${DEFAULT_LOCALE}`);
const from = reference.keys;

describe('locales', () => {
    it(`${DEFAULT_LOCALE} is the reference and has texts`, () => {
        assert.ok(from.size > 0);
    });

    for (const { code, keys } of languages) {
        if (code === DEFAULT_LOCALE) {
            continue;
        }
        it(`${code} has the same keys as ${DEFAULT_LOCALE}`, () => {
            const missing = [...from.keys()].filter(k => !keys.has(k));
            const extra = [...keys.keys()].filter(k => !from.has(k));
            assert.deepEqual({ missing, extra }, { missing: [], extra: [] });
        });

        it(`${code} keeps the placeholders of ${DEFAULT_LOCALE}`, () => {
            const wrong = [...from.entries()]
                .filter(([k, names]) => keys.has(k) && keys.get(k) !== names)
                .map(([k, names]) => `${k}: ${DEFAULT_LOCALE} {${names}} `
                    + `${code} {${keys.get(k)}}`);
            assert.deepEqual(wrong, []);
        });
    }
});
