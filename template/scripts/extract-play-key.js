#!/usr/bin/env node

const fs   = require('fs');
const path = require('path');

const APP_PATH = process.env.UMPORDEZ_APP || '{{MOBILE_DIR}}';
const REPO_ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(REPO_ROOT, 'server', '.env');
const OUT_PATH = path.join(REPO_ROOT, APP_PATH, 'google-play-key.json');
const KEY_NAME = 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON';

function fail(msg) {
    console.error(`[extract-play-key] ${msg}`);
    process.exit(1);
}

if (!fs.existsSync(ENV_PATH)) {
    fail(`${ENV_PATH} not found`);
}

const env = fs.readFileSync(ENV_PATH, 'utf8');
const match = env.match(new RegExp(`^${KEY_NAME}=(.*)$`, 'm'));
if (!match) {
    fail(`${KEY_NAME} not in ${ENV_PATH}`);
}

let value = match[1].trim();
if (
    (value.startsWith('"') && value.endsWith('"'))
    || (value.startsWith("'") && value.endsWith("'"))
) {
    value = value.slice(1, -1);
}

let parsed;
try {
    parsed = JSON.parse(value);
} catch (e) {
    fail(`${KEY_NAME} is not valid JSON: ${e.message}`);
}
if (parsed.type !== 'service_account') {
    fail(`expected type=service_account, got type=${parsed.type}`);
}

fs.writeFileSync(
    OUT_PATH,
    JSON.stringify(parsed, null, 2) + '\n',
    { mode: 0o600 }
);

fs.chmodSync(OUT_PATH, 0o600);

const masked = (parsed.client_email || '').replace(/.(?=.{8})/g, '*');
console.log(`[extract-play-key] wrote ${OUT_PATH}`);
console.log(`[extract-play-key]   client_email=${masked}`);
console.log(`[extract-play-key]   project_id=${parsed.project_id}`);
