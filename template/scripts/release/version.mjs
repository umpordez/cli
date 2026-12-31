import { join } from 'node:path';
import { APP, readJson } from '../store/lib.mjs';

const { expo } = readJson(join(APP, 'app.json'));
export const VERSION = expo.version;
export const BUILD = String(expo.ios?.buildNumber ?? '');
export const CODE = String(expo.android?.versionCode ?? '');

export function nameOf(version, code, build) {
    return `${version} (Android versionCode ${code}, iOS build ${build})`;
}
