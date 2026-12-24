import { sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { APP, answerTo, readJson, whileWaiting } from './lib.mjs';

const API = 'https://api.appstoreconnect.apple.com/v1';
const REQUEST_SECONDS = 60;
const RETRIES = 3;
const RETRY_WAIT = 2000;
const TOKEN_SECONDS = 600;

export const KEY_HELP = `App Store Connect → Users and Access → Integrations →
App Store Connect API: make a team key that can send versions (App
Manager), download the .p8 and keep it out of git. One key serves every
app of the account. In the environment of your shell:
  EXPO_ASC_API_KEY_PATH, EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID
or in eas.json, submit.production.ios:
  ascApiKeyPath, ascApiKeyId, ascApiKeyIssuerId`;

export function appleAccess() {
    const ios = readJson(join(APP, 'eas.json')).submit?.production?.ios ?? {};
    const { env } = process;
    const keyFile = env.EXPO_ASC_API_KEY_PATH
        ? resolve(env.EXPO_ASC_API_KEY_PATH)
        : ios.ascApiKeyPath && resolve(APP, ios.ascApiKeyPath);
    const access = {
        appId: ios.ascAppId,
        keyFile,
        keyId: env.EXPO_ASC_KEY_ID || ios.ascApiKeyId,
        issuerId: env.EXPO_ASC_ISSUER_ID || ios.ascApiKeyIssuerId
    };
    if (!/^\d+$/.test(access.appId ?? '')) {
        throw new Error('eas.json has no submit.production.ios.ascAppId, the '
            + 'number of the app in App Store Connect.');
    }
    if (!keyFile || !access.keyId || !access.issuerId) {
        throw new Error(`No App Store Connect API key.\n${KEY_HELP}`);
    }
    if (!existsSync(keyFile)) {
        throw new Error(`The App Store Connect key is not at ${keyFile}`);
    }
    return access;
}

function tokenOf({ keyFile, keyId, issuerId }) {
    const base64url = data =>
        Buffer.from(JSON.stringify(data)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const claim = `${base64url({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.`
        + base64url({
            iss: issuerId,
            iat: now,
            exp: now + TOKEN_SECONDS,
            aud: 'appstoreconnect-v1'
        });
    const signature = sign('sha256', Buffer.from(claim), {
        key: readFileSync(keyFile, 'utf8'), dsaEncoding: 'ieee-p1363'
    });
    return `${claim}.${signature.toString('base64url')}`;
}

function reasonOf(body) {
    try {
        const errors = JSON.parse(body).errors.flatMap(error => [
            error, ...Object.values(error.meta?.associatedErrors ?? {}).flat()
        ]);
        return errors.map(({ title, detail }) => detail ?? title)
            .join('\n  ');
    } catch {
        return body.slice(0, 600);
    }
}

export function appleApi(access) {
    return async function call(method, path, data) {
        const retries = method === 'GET' ? RETRIES : 0;
        for (let attempt = 1; ; attempt += 1) {
            const { isOk, status, body } = await whileWaiting(
                'Apple', () => answerTo(`${API}${path}`, {
                    method,
                    headers: {
                        Authorization: `Bearer ${tokenOf(access)}`,
                        'Content-Type': 'application/json'
                    },
                    body: data && JSON.stringify({ data })
                }, REQUEST_SECONDS)
            );
            if (isOk) {
                return body ? JSON.parse(body) : {};
            }
            const canRepeat = status === null || status >= 500;
            if (!canRepeat || attempt > retries) {
                const hint = [401, 403].includes(status)
                    ? `\n\nApple refused the key.\n${KEY_HELP}` : '';
                throw new Error(`App Store Connect, ${method} `
                    + `${path.split('?')[0]}: ${status ?? 'no answer'}\n  `
                    + reasonOf(body) + hint);
            }
            await sleep(attempt * RETRY_WAIT);
        }
    };
}
