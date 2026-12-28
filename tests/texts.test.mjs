import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, resolveDetails } from '../core/details.mjs';
import { LANGUAGES } from '../core/languages.mjs';
import { isBinary, renderTemplate } from '../core/render.mjs';

const SITE_LOCALES = /^ui\/site\/i18n\/locales\/(?!index\.ts$)(.+)\.ts$/;
const READ_BY_PEOPLE = /\.(ejs|html|txt|json|md|ts|tsx)$/;

const NEVER = [
    /\bby umpordez\b/i,
    /\b(an?|um|uma|una) app (by|da|de|do|por) umpordez\b/i,
    /\bapp by\b/i,
    /\btrademarks?\b/i,
    /\bmarcas? (registradas?|comercia(l|is|les))\b/i,
    /all rights reserved/i,
    /todos os direitos reservados/i,
    /todos los derechos reservados/i
];

const CLAIMS_NOBODY_CHECKED = [
    /LGPD/,
    /\bAWS\b/,
    /100% (cloud|nuvem|en la nube)/i,
    /no ads|sem anúncios|sin anuncios/i,
    /no trackers|sem rastreadores|sin rastreadores/i,
    /transform(ar)? (your|sua|tu) opera/i
];

async function render(preset, answers = {}) {
    return renderTemplate(resolveDetails({
        ...PRESETS[preset].details,
        name: 'Meu App',
        description: 'Uma frase do dono',
        outputDir: '/nowhere',
        locales: Object.keys(LANGUAGES),
        ...answers
    }));
}

async function messages(text) {
    const url = 'data:text/javascript;base64,'
        + Buffer.from(text).toString('base64');
    return (await import(url)).default;
}

function leaves(value, key = '') {
    if (typeof value === 'string') {
        return [[key, value]];
    }
    return Object.entries(value).flatMap(([name, inner]) =>
        leaves(inner, key ? `${key}.${name}` : name)
    );
}

async function siteTexts(files) {
    const out = {};
    for (const [rel, content] of files) {
        const [, code] = SITE_LOCALES.exec(rel) ?? [];
        if (code) {
            out[code] = leaves(await messages(content.toString()));
        }
    }
    return out;
}

const WITH_A_SITE = [
    ['web', {}],
    ['saas', {}],
    ['saas', { appLanding: false }],
    ['local', {
        components: { ...PRESETS.local.details.components, site: true }
    }]
];

describe('texts', () => {
    for (const preset of Object.keys(PRESETS)) {
        it(`${preset}: no credit, no trademark notice`, async () => {
            const files = await render(preset, { storeKit: undefined });
            for (const [rel, content] of files) {
                if (isBinary(rel) || !READ_BY_PEOPLE.test(rel)) {
                    continue;
                }
                const text = content.toString();
                for (const pattern of NEVER) {
                    assert.doesNotMatch(text, pattern, rel);
                }
            }
        });
    }

    for (const [preset, answers] of WITH_A_SITE) {
        const name = `${preset} ${JSON.stringify(answers)}`;

        it(`${name}: every language has the same site texts`, async () => {
            const texts = await siteTexts(await render(preset, answers));
            const codes = Object.keys(texts);
            assert.deepEqual(codes.sort(), Object.keys(LANGUAGES).sort());

            const [first, ...others] = codes;
            const keys = texts[first].map(([key]) => key);
            const starter = texts[first]
                .filter(([, text]) => text.includes('TODO'))
                .map(([key]) => key);
            assert.ok(starter.length > 5, 'starter texts are marked');
            for (const code of others) {
                assert.deepEqual(
                    texts[code].map(([key]) => key), keys, code
                );
                assert.deepEqual(
                    texts[code]
                        .filter(([, text]) => text.includes('TODO'))
                        .map(([key]) => key),
                    starter,
                    `${code} marks the same texts`
                );
            }
        });

        it(`${name}: a starter text starts with TODO, and the site `
            + 'claims nothing about a product it does not know',
        async () => {
            const files = await render(preset, answers);
            const texts = await siteTexts(files);
            for (const [code, list] of Object.entries(texts)) {
                for (const [key, text] of list) {
                    if (text.includes('TODO')) {
                        assert.match(text, /^TODO: /, `${code} ${key}`);
                    }
                    if (/^(privacy|terms)\./.test(key)) {
                        continue;
                    }
                    for (const pattern of CLAIMS_NOBODY_CHECKED) {
                        assert.doesNotMatch(
                            text, pattern, `${code} ${key}`
                        );
                    }
                }
            }

            const views = [...files]
                .filter(([rel]) => /^ui\/site\/views\/.+\.ejs$/.test(rel))
                .map(([, content]) => content.toString())
                .join('\n');
            const used = new Set(
                [...views.matchAll(/\bt\(\s*['`]([\w.]+)['`]/g)]
                    .map(([, key]) => key)
            );
            const [list] = Object.values(texts);
            const known = list.map(([key]) => key);
            for (const key of used) {
                assert.ok(
                    known.some(k => k === key || k.startsWith(`${key}.`)),
                    `a view reads ${key}, which no locale has`
                );
            }
        });
    }
});
