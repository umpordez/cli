import { createSign } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { APP, answerTo, readJson, whileWaiting } from './lib.mjs';

const API = 'https://androidpublisher.googleapis.com';
export const RETRIES = 3;
export const RETRY_WAIT = 2000;
const REQUEST_SECONDS = 60;
const UPLOAD_SECONDS = 240;
const COMMIT_SECONDS = 180;
const DROP_SECONDS = 20;
const JSON_BODY = { 'Content-Type': 'application/json' };

const EAS = join(APP, 'eas.json');
const { submit } = existsSync(EAS) ? readJson(EAS) : {};
const android = submit?.production?.android ?? {};
export const packageName = android.applicationId
    ?? readJson(join(APP, 'app.json')).expo.android.package;
export const keyFile = resolve(
    APP, android.serviceAccountKeyPath ?? './google-play-key.json'
);
export const TRACK = android.track ?? 'internal';

const MAYBE_SAVED = `Google may have saved it or not: all of it or nothing,
never a part. It was not sent twice. See what Play has with
  node scripts/store/play-listing.mjs --check
and run this again if it is not there: that is safe.`;

const HINTS = [
    [/has not been used in project|it is disabled|accessNotConfigured/i,
        'Turn on the "Google Play Android Developer API" in the Google '
        + 'Cloud project of the service account, wait a few minutes and '
        + 'run this again.'],
    [/caller does not have permission|permissionDenied/i,
        'The service account has no access to this app. Play Console → '
        + 'Users and permissions → invite the client_email of the key '
        + 'file, with the permissions of this app to edit the store '
        + 'presence and manage releases. It can take some hours to '
        + 'apply.'],
    [/package not found|applicationNotFound|no application was found/i,
        `Play has no app with the package ${packageName} yet. Create `
        + 'the app in the Play Console and upload its first .aab by '
        + 'hand (Testing → Internal testing): the package exists for '
        + 'the API only after that upload.'],
    [/invalid_grant|invalid_client/i,
        'Google refused the key: it was deleted or replaced, or this '
        + 'machine\'s clock is wrong. Make a new JSON key for the '
        + 'service account and save it over the file.']
];

function explain(what, status, body) {
    const hint = HINTS.find(([pattern]) => pattern.test(body))?.[1];
    return `${what}: ${status} ${body.slice(0, 600)}`
        + (hint ? `\n\n${hint}` : '');
}

export class NoAnswer extends Error {}

class LostCommit extends Error {}

async function request(
    what, url, options,
    { seconds = REQUEST_SECONDS, retries = RETRIES, attempt = 1 } = {}
) {
    const { isOk, status, body } = await whileWaiting(
        'Google', () => answerTo(url, options, seconds)
    );
    if (isOk) {
        return body ? JSON.parse(body) : {};
    }
    const message = explain(what, status ?? 'no answer,', body);
    if (status !== null && status < 500) {
        throw new Error(message);
    }
    if (attempt > retries) {
        throw new NoAnswer(message);
    }
    console.log(`  ${what}: ${status ?? body}, trying again `
        + `(${attempt} of ${retries})`);
    await sleep(attempt * RETRY_WAIT);
    return request(what, url, options, {
        seconds, retries, attempt: attempt + 1
    });
}

async function token() {
    const key = readJson(keyFile);
    const now = Math.floor(Date.now() / 1000);
    const base64url = data =>
        Buffer.from(JSON.stringify(data)).toString('base64url');
    const claim = `${base64url({ alg: 'RS256', typ: 'JWT' })}.`
        + base64url({
            iss: key.client_email,
            scope: 'https://www.googleapis.com/auth/androidpublisher',
            aud: key.token_uri,
            iat: now,
            exp: now + 600
        });
    const signature = createSign('RSA-SHA256').update(claim)
        .sign(key.private_key, 'base64url');
    const data = await request('token', key.token_uri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: `${claim}.${signature}`
        })
    });
    return data.access_token;
}

class PlayEdit {
    app = `/androidpublisher/v3/applications/${packageName}`;

    constructor(accessToken) {
        this.bearer = { Authorization: `Bearer ${accessToken}` };
    }

    async open() {
        console.log('  opening an edit: nothing changes on Play until it is '
            + 'saved at the end');
        const { id } = await this.api('POST', `${API}${this.app}/edits`);
        this.path = `${this.app}/edits/${id}`;
        this.url = `${API}${this.path}`;
    }

    api(method, url, { body, headers, what, ...limits } = {}) {
        return request(
            what ?? `${method} ${url.split(packageName)[1]}`,
            url,
            { method, body, headers: { ...this.bearer, ...headers } },
            limits
        );
    }

    get(path) {
        return this.api('GET', `${this.url}${path}`);
    }

    delete(path) {
        return this.api('DELETE', `${this.url}${path}`);
    }

    send(method, path, data) {
        return this.api(method, `${this.url}${path}`, {
            body: JSON.stringify(data), headers: JSON_BODY
        });
    }

    upload(what, path, { bytes, type }) {
        return this.api(
            'POST', `${API}/upload${this.path}${path}?uploadType=media`,
            {
                body: bytes,
                headers: { 'Content-Type': type },
                what,
                seconds: UPLOAD_SECONDS,
                retries: 0
            }
        );
    }

    async drop() {
        try {
            await this.api('DELETE', this.url, {
                seconds: DROP_SECONDS, retries: 0
            });
        } catch (err) {
            console.error('The edit stays open, unpublished, until Google '
                + `drops it: ${err.message}`);
        }
    }

    async commit() {
        console.log('  saving the edit: Google checks all of it, it can take '
            + 'a minute');
        try {
            await this.sendCommit(':commit');
            return true;
        } catch (err) {
            if (err instanceof LostCommit
                || !/changesNotSentForReview/.test(err.message)) {
                throw err;
            }
            await this.sendCommit(':commit?changesNotSentForReview=true');
            console.log('Saved, not sent for review: Play Console → '
                + 'Publishing overview → send the changes.');
            return false;
        }
    }

    async sendCommit(path) {
        try {
            await this.api('POST', `${this.url}${path}`, {
                what: 'saving the edit', seconds: COMMIT_SECONDS, retries: 0
            });
        } catch (err) {
            throw err instanceof NoAnswer
                ? new LostCommit(`${err.message}\n\n${MAYBE_SAVED}`)
                : err;
        }
    }
}

async function openEdit() {
    console.log('  signing in to Google');
    const edit = new PlayEdit(await token());
    await edit.open();
    return edit;
}

export async function readPlay(work) {
    const edit = await openEdit();
    try {
        return await work(edit);
    } finally {
        await edit.drop();
    }
}

export async function changePlay(work) {
    const edit = await openEdit();
    try {
        await work(edit);
        return await edit.commit();
    } catch (err) {
        if (!(err instanceof LostCommit)) {
            console.error('  stopped: nothing changed on Google Play');
            await edit.drop();
        }
        throw err;
    }
}
