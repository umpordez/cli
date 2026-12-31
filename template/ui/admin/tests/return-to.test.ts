import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginUrl, returnTo, safeReturnTo } from '@/lib/return-to';

test('return: only to a page of this admin', () => {
    for (const page of ['/admin/users', '/account/1/members?page=2']) {
        assert.equal(safeReturnTo(page), page);
    }
    for (const page of [
        null, '', '/', '//evil.test', '/\\evil.test', '/\t/evil.test',
        'https://evil.test',
        'javascript:alert(1)', '/login', '/login?next=/admin'
    ]) {
        assert.equal(safeReturnTo(page), null, String(page));
    }
});

test('return: the login keeps the page someone was in', () => {
    window.history.replaceState(null, '', '/admin/users?page=2');
    const url = loginUrl();
    window.history.replaceState(null, '', url);
    assert.equal(window.location.pathname, '/login');
    assert.equal(returnTo(), '/admin/users?page=2');

    window.history.replaceState(null, '', '/login');
    assert.equal(loginUrl(), '/login');
    assert.equal(returnTo(), null);
});
