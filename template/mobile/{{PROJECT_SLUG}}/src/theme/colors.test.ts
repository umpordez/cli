/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SKINS } from './colors';
import {
    composite, contrast, luminance, palettePairs, parseColor
} from './contrast';

describe('contrast', () => {
    it('matches the WCAG reference values', () => {
        assert.equal(contrast('#000000', '#FFFFFF').toFixed(2), '21.00');
        assert.equal(contrast('#FFFFFF', '#FFFFFF'), 1);
        // #767676 is the classic lightest gray that passes on white.
        assert.ok(contrast('#767676', '#FFFFFF') >= 4.5);
        assert.ok(contrast('#777777', '#FFFFFF') < 4.5);
    });

    it('paints a translucent background over its base', () => {
        const onWhite = contrast('#000000', 'rgba(0, 0, 0, 0.5)');
        const onBlack = contrast(
            '#FFFFFF', 'rgba(0, 0, 0, 0.5)', '#000000'
        );
        assert.ok(onWhite < 21 && onWhite > 1);
        assert.equal(onBlack, 21);
    });

    it('parses the color formats the palettes use', () => {
        assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
        assert.deepEqual(
            parseColor('rgba(18, 161, 80, 0.12)'),
            { r: 18, g: 161, b: 80, a: 0.12 }
        );
        assert.throws(() => parseColor('teal'));
    });
});

// Every skin, both modes: the pairs the screens draw (see
// palettePairs) must reach their WCAG threshold.
describe('skins are readable', () => {
    for (const skin of SKINS) {
        for (const mode of ['light', 'dark'] as const) {
            it(`${skin.id} ${mode}`, () => {
                const failures = palettePairs(skin[mode])
                    .map(p => ({ ...p, ratio: contrast(p.fg, p.bg, p.base) }))
                    .filter(p => p.ratio < p.min)
                    .map(p => `${p.name}: ${p.ratio.toFixed(2)} < ${p.min}`);
                assert.deepEqual(failures, []);
            });
        }
    }
});

// The steps have a direction: light mode goes down from the page
// (soft surface, then track), dark mode lifts (track, card, soft
// surface), so a track is never lighter than the fill drawn on it.
describe('surfaces keep their order', () => {
    const lum = (c: string) => luminance(composite(c, c));
    for (const skin of SKINS) {
        it(skin.id, () => {
            const l = skin.light;
            assert.ok(lum(l.card) > lum(l.bg));
            assert.ok(lum(l.bg) > lum(l.cardAlt));
            assert.ok(lum(l.cardAlt) > lum(l.bgSoft));
            const d = skin.dark;
            assert.ok(lum(d.bg) < lum(d.bgSoft));
            assert.ok(lum(d.bgSoft) < lum(d.card));
            assert.ok(lum(d.card) < lum(d.cardAlt));
        });
    }
});
