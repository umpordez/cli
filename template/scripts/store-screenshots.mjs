#!/usr/bin/env node
/**
 * store-screenshots: writes in store.config.json the App Store
 * screenshots that are on disk, per locale, so `eas metadata:push`
 * (eas-cli 28 or newer) sends them with the texts.
 *
 *   node scripts/store-screenshots.mjs
 *
 * shots.sh runs it after framing. The config only ever lists files
 * that exist: a set that is gone leaves the config too, because eas
 * skips a missing file with a warning and the store gets a short set.
 * Slots you add by hand are kept (check-store.mjs checks them).
 *
 * iPhone: the 6.9" set (1320×2868, or the older 1290×2796), which
 * App Store Connect files under APP_IPHONE_67 and scales down for
 * every smaller iPhone. iPad: the 13" set, when shots.sh made one.
 */

import { writeFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { APP, STORE_CONFIG, images, readJson } from './store/lib.mjs';

// App Store slot → sets of shots.sh, the first that exists.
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
            // Relative to the app folder, where eas runs.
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
