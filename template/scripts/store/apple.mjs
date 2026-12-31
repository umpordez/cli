import { spawnSync } from 'node:child_process';
import { sign } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    APP, APP_PATH, REPO, answerTo, appleKey, easEnv, readJson, whileWaiting
} from './lib.mjs';

const KEY_API = 'https://api.appstoreconnect.apple.com/v1';
const LOGIN_API = 'https://appstoreconnect.apple.com/iris/v1';
const REQUEST_SECONDS = 60;
const RETRIES = 3;
const RETRY_WAIT = 2000;
const TOKEN_SECONDS = 600;
const EAS_LOGIN = 'build/credentials/ios/appstore/authenticate.js';

const KEY_HELP = `With a key there is no login. It is made in App Store
Connect → Users and Access → Integrations, and goes in the project, in
${APP_PATH}/eas.json, submit.production.ios:
  "ascApiKeyPath": "./app-store-key.p8",
  "ascApiKeyId": "...", "ascApiKeyIssuerId": "..."
or in ${APP_PATH}/.env (or the .env of the root):
  EXPO_ASC_API_KEY_PATH, EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID`;

export function appleAppId() {
    const { ascAppId } =
        readJson(join(APP, 'eas.json')).submit?.production?.ios ?? {};
    if (!/^\d+$/.test(ascAppId ?? '')) {
        throw new Error(`${APP_PATH}/eas.json has no `
            + 'submit.production.ios.ascAppId, the number of the app in App '
            + 'Store Connect.');
    }
    return ascAppId;
}

function checkKey({ file, id }) {
    if (!file || !id) {
        throw new Error('The App Store Connect key is half filled in: it '
            + `needs the file and its id.\n${KEY_HELP}`);
    }
    if (!existsSync(file)) {
        throw new Error(`The App Store Connect key is not at ${file}`);
    }
    if (!file.startsWith(`${REPO}/`)) {
        return;
    }
    const { status } = spawnSync(
        'git', ['check-ignore', '--quiet', file], { cwd: REPO }
    );
    if (status === 1) {
        throw new Error(`git does not ignore ${file}, and a key never goes `
            + 'in a commit. Add *.p8 to .gitignore.');
    }
}

function tokenOf({ file, id, issuer }) {
    const base64url = data =>
        Buffer.from(JSON.stringify(data)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const claim = `${base64url({ alg: 'ES256', kid: id, typ: 'JWT' })}.`
        + base64url({
            ...(issuer ? { iss: issuer } : { sub: 'user' }),
            iat: now,
            exp: now + TOKEN_SECONDS,
            aud: 'appstoreconnect-v1'
        });
    const signature = sign('sha256', Buffer.from(claim), {
        key: readFileSync(file, 'utf8'), dsaEncoding: 'ieee-p1363'
    });
    return `${claim}.${signature.toString('base64url')}`;
}

function askWithKey(key) {
    checkKey(key);
    return (method, path, body) => answerTo(`${KEY_API}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${tokenOf(key)}`,
            'Content-Type': 'application/json'
        },
        body
    }, REQUEST_SECONDS);
}

function easFolder() {
    const command = (process.env.PATH ?? '').split(delimiter)
        .map(dir => join(dir, 'eas')).find(existsSync);
    if (!command) {
        return null;
    }
    const inPlace = join(dirname(realpathSync(command)), '..');
    if (existsSync(join(inPlace, EAS_LOGIN))) {
        return inPlace;
    }
    const { stdout } = spawnSync(
        'npm', ['root', '--global'], { encoding: 'utf8' }
    );
    const global = join((stdout ?? '').trim(), 'eas-cli');
    return existsSync(join(global, EAS_LOGIN)) ? global : null;
}

function useProjectLogin() {
    const { appleId } =
        readJson(join(APP, 'eas.json')).submit?.production?.ios ?? {};
    Object.assign(process.env, {
        ...(appleId?.includes('@') ? { EXPO_APPLE_ID: appleId } : {}),
        ...easEnv()
    });
}

async function askWithLogin() {
    const eas = easFolder();
    if (!eas) {
        throw new Error('To talk to the App Store it needs eas, for its '
            + `login: npm install -g eas-cli\n${KEY_HELP}`);
    }
    console.log('  with the Apple login of eas');
    useProjectLogin();
    let client = null;
    let jar = null;
    try {
        const load = createRequire(join(eas, 'package.json'));
        const { authState } =
            await load(join(eas, EAS_LOGIN)).authenticateAsync();
        const { Session, getRequestClient } = load('@expo/apple-utils');
        client = getRequestClient();
        ({ jar } = await Session.getSessionForProviderIdAsync(
            authState.context.providerId
        ));
    } catch (err) {
        throw new Error(`The Apple login of eas did not work: ${err.message}\n`
            + KEY_HELP, { cause: err });
    }
    return async (method, path, body) => {
        try {
            const { status, data } = await client.request({
                method,
                url: `${LOGIN_API}${path}`,
                data: body,
                jar,
                withCredentials: true,
                headers: { 'Content-Type': 'application/json' },
                timeout: REQUEST_SECONDS * 1000,
                transformResponse: text => text,
                validateStatus: () => true
            });
            return {
                isOk: status >= 200 && status < 300, status, body: data ?? ''
            };
        } catch (err) {
            return { isOk: false, status: null, body: err.message };
        }
    };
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

function refusalHint(status, key) {
    return [401, 403].includes(status)
        ? `\n\nApple refused ${key ? `the key ${key.id}` : 'this login'}: `
            + 'it may not have the role to send a version (App Manager, '
            + 'Admin).'
        : '';
}

class AppStoreConnect {
    constructor(ask, key) {
        this.ask = ask;
        this.key = key;
    }

    async call(method, path, data, attempt = 1) {
        const { isOk, status, body } = await whileWaiting('Apple', () =>
            this.ask(method, path, data && JSON.stringify({ data })));
        if (isOk) {
            return body ? JSON.parse(body) : {};
        }
        const canRepeat = method === 'GET' && attempt <= RETRIES
            && (status === null || status >= 500);
        if (!canRepeat) {
            throw new Error(`App Store Connect, ${method} `
                + `${path.split('?')[0]}: ${status ?? 'no answer'}\n  `
                + reasonOf(body) + refusalHint(status, this.key));
        }
        await sleep(attempt * RETRY_WAIT);
        return this.call(method, path, data, attempt + 1);
    }
}

export async function appleApi() {
    const key = appleKey();
    const store = new AppStoreConnect(
        key ? askWithKey(key) : await askWithLogin(), key
    );
    return (method, path, data) => store.call(method, path, data);
}
