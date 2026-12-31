import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import i18n from '@/i18n';
import fetchApi, { ApiError, fieldErrors } from '@/lib/fetch-api';
import { FakeApi } from './fake-api';

let api: FakeApi;

beforeEach(() => {
    api = new FakeApi();
    localStorage.setItem('user', '{}');
    window.history.replaceState(null, '', '/admin/users?page=2');
});

afterEach(() => {
    mock.restoreAll();
    localStorage.clear();
});

async function errorOf(request: Promise<unknown>): Promise<ApiError> {
    const [result] = await Promise.allSettled([request]);
    assert.equal(result.status, 'rejected');
    assert.ok(result.reason instanceof ApiError);
    return result.reason;
}

test('session: an old one is renewed once, and nobody notices', async () => {
    let isOld = true;
    api.on('GET users', () => isOld
        ? { status: 401, body: { ok: false } }
        : { body: { ok: true, rows: [1] } });
    api.on('POST auth/refresh', () => {
        isOld = false;
        return {};
    });

    const answers = await Promise.all([
        fetchApi<{ rows: number[] }>('users'),
        fetchApi<{ rows: number[] }>('users')
    ]);
    assert.deepEqual(answers.map(({ rows }) => rows), [[1], [1]]);
    assert.equal(api.count('POST auth/refresh'), 1);
    assert.equal(localStorage.getItem('user'), '{}');
});

test('session: one that ended goes to the login, and comes back', async () => {
    api.on('GET users', { status: 401, body: { ok: false } });
    api.on('POST auth/refresh', { status: 401, body: { ok: false } });

    assert.equal((await errorOf(fetchApi('users'))).status, 401);
    assert.equal(api.count('GET users'), 1);
    assert.equal(localStorage.getItem('user'), null);
    assert.equal(window.location.pathname, '/login');
    assert.equal(
        new URLSearchParams(window.location.search).get('next'),
        '/admin/users?page=2'
    );
});

test('login: a wrong password is an answer, not a session', async () => {
    api.on('POST login', {
        status: 401, body: { ok: false, message: 'no', code: 'loginInvalid' }
    });
    const error = await errorOf(fetchApi('login', {}, 'POST'));
    assert.deepEqual([error.message, error.code], ['no', 'loginInvalid']);
    assert.equal(api.count('POST auth/refresh'), 0);
    assert.equal(window.location.pathname, '/admin/users');
});

test('errors: what the server did not say has a text of ours', async () => {
    const texts = {
        413: 'errors.tooLarge',
        429: 'errors.tooManyRequests',
        503: 'errors.unavailable',
        500: 'errors.generic'
    } as const;
    for (const [status, key] of Object.entries(texts)) {
        api.on('GET users', { status: Number(status), body: {} });
        const { message } = await errorOf(fetchApi('users'));
        assert.equal(message, i18n.t(key), status);
    }

    mock.method(globalThis, 'fetch', () => Promise.reject(new Error('off')));
    const offline = await errorOf(fetchApi('users'));
    assert.deepEqual(
        [offline.status, offline.message], [0, i18n.t('errors.network')]
    );
});

test('errors: each field knows its own', async () => {
    api.on('POST users', {
        status: 400,
        body: { ok: false, errors: [{ field: 'email', message: 'bad' }] }
    });
    assert.deepEqual(
        fieldErrors(await errorOf(fetchApi('users', {}, 'POST'))),
        { email: 'bad' }
    );
    assert.deepEqual(fieldErrors(new Error('other')), {});
});

test('request: filters in the address, JSON or a file in the body',
    async () => {
        api.on('GET users', {}).on('POST users', {}).on('POST avatar', {});
        await fetchApi('users', { page: 2, search: undefined, limit: null });
        await fetchApi('users', { name: 'Ana' }, 'POST');
        await fetchApi('avatar', new FormData(), 'POST');

        const [list, saved, sent] = api.calls;
        assert.deepEqual(list?.query, { page: '2' });
        assert.equal(list?.headers.get('Accept-Language'), i18n.language);
        assert.equal(saved?.body, '{"name":"Ana"}');
        assert.equal(saved?.headers.get('Content-Type'), 'application/json');
        assert.ok(sent?.body instanceof FormData);
        assert.equal(sent?.headers.get('Content-Type'), null);
    });
