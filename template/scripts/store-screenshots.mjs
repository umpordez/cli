#!/usr/bin/env node

import { writeFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { APP, STORE_CONFIG, images, readJson } from './store/lib.mjs';

const SLOTS = {
    APP_IPHONE_67: ['iphone69', 'iphone'],
    APP_IPAD_PRO_3GEN_129: ['ipad']
};

const config = readJson(STORE_CONFIG);
const before = JSON.stringify(config);

for (const [locale, info] of Object.entries(config.apple.info)) {
    const screenshots = { ...info.screenshots };
    for (const [slot, presets] of Object.entries(SLOTS)) {
        const files = presets.map(preset => images(preset, locale))
            .find(found => found.length) ?? [];
        if (files.length) {
            screenshots[slot] = files
                .map(file => relative(APP, file).split(sep).join('/'));
        } else {
            delete screenshots[slot];
        }
    }
    const listed = Object.entries(screenshots)
        .map(([slot, files]) => `${slot} ${files.length}`);
    console.log(`  ${locale}: ${listed.join(', ') || 'no screenshots'}`);
    if (listed.length) {
        info.screenshots = screenshots;
    } else {
        delete info.screenshots;
    }
}

if (JSON.stringify(config) === before) {
    console.log('store.config.json already lists them.');
} else {
    writeFileSync(STORE_CONFIG, `${JSON.stringify(config, null, 4)}\n`);
    console.log('store.config.json updated.');
}
