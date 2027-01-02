#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const APP = process.env.UMPORDEZ_APP || '{{MOBILE_DIR}}';
const KEY_VARIABLE = 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON';
const KEY_LINE = new RegExp(`^${KEY_VARIABLE}=(['"]?)(.+)\\1\\s*$`, 'm');
const ENV_FILES = [`${APP}/.env`, 'server/.env', '.env'];

function fail(message) {
    console.error(`[extract-play-key] ${message}`);
    process.exit(1);
}

function readKey() {
    const text = ENV_FILES.map(file => path.join(ROOT, file))
        .filter(file => fs.existsSync(file))
        .map(file => KEY_LINE.exec(fs.readFileSync(file, 'utf8'))?.[2])
        .find(Boolean);
    if (!text) {
        fail(`${KEY_VARIABLE} not in ${ENV_FILES.join(' nor in ')}`);
    }
    try {
        return JSON.parse(text);
    } catch (err) {
        return fail(`${KEY_VARIABLE} is not valid JSON: ${err.message}`);
    }
}

const key = readKey();
if (key.type !== 'service_account') {
    fail(`expected type=service_account, got type=${key.type}`);
}

const file = path.join(ROOT, APP, 'google-play-key.json');
fs.writeFileSync(file, `${JSON.stringify(key, null, 2)}\n`, { mode: 0o600 });
fs.chmodSync(file, 0o600);
console.log(`[extract-play-key] wrote ${file}, of ${key.project_id}`);
