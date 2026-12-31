import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    act, cleanup, fireEvent, render, screen, waitFor
} from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import App from '@/app';
import { ConfirmProvider } from '@/hooks/use-confirm';
import i18n from '@/i18n';
import { queryClient } from '@/lib/query-client';
import type { Role } from '@shared/role';
import { router } from '@/router';
import { keepAddressUntilReload } from './browser';
import { FakeApi } from './fake-api';

const ACCOUNT = { id: 'padaria', name: 'Padaria', status: 'active' };
const REFUSED = { status: 401, body: { ok: false } };
let api: FakeApi;

keepAddressUntilReload();

beforeEach(() => {
    api = new FakeApi();
    api.on('GET auth', REFUSED).on('POST auth/refresh', REFUSED);
    api.on('GET user/accounts', {
        body: { ok: true, accounts: [{ account: ACCOUNT, role: 'owner' }] }
    });
    api.on('GET admin/users', {
        body: { ok: true, rows: [], total: 0, page: 1, totalPages: 0 }
    });
});

afterEach(() => {
    cleanup();
    mock.restoreAll();
    localStorage.clear();
    queryClient.clear();
});

function signIn(role: 'admin' | 'user', inAccount: Role = 'user'): void {
    const user = {
        id: 'ana', name: 'Ana', email: 'ana@test.local', role, avatar_url: null
    };
    api.on('GET auth', ({ query }) => ({
        body: query.account
            ? { ok: true, user, account: ACCOUNT, role: inAccount }
            : { ok: true, user }
    }));
    api.on('POST login', { body: { ok: true, user } });
}

async function open(path: string): Promise<void> {
    await act(() => router.navigate(path));
    render(
        <QueryClientProvider client={queryClient}>
            <ConfirmProvider>
                <App />
            </ConfirmProvider>
        </QueryClientProvider>
    );
}

async function arrivesAt(path: string): Promise<void> {
    await waitFor(() => {
        const { pathname, search } = router.state.location;
        assert.equal(`${pathname}${search}`, path);
        assert.equal(router.state.navigation.state, 'idle');
    });
}

function links(): (string | null)[] {
    return screen.getAllByRole('link').map(link => link.getAttribute('href'));
}

test('login: goes back to the page that asked for it', async () => {
    await open('/admin/users');
    await arrivesAt('/login?next=%2Fadmin%2Fusers');

    signIn('admin');
    fireEvent.change(
        await screen.findByLabelText(i18n.t('common.email')),
        { target: { value: 'ana@test.local' } }
    );
    fireEvent.change(
        screen.getByLabelText(i18n.t('common.password')),
        { target: { value: 'secret' } }
    );
    fireEvent.click(
        screen.getByRole('button', { name: i18n.t('login.submit') })
    );
    await arrivesAt('/admin/users');
    const sent = api.calls.find(({ route }) => route === 'POST login');
    assert.equal(
        sent?.body, '{"email":"ana@test.local","password":"secret"}'
    );
});

test('admin: only who is one sees it, the others see their accounts',
    async () => {
        signIn('user');
        await open('/admin/users');
        await arrivesAt('/user/select-account');
        await screen.findByText('Padaria');
        assert.ok(!links().includes('/admin/dashboard'));
        assert.equal(api.count('GET admin/users'), 0);
        cleanup();

        signIn('admin');
        await open('/admin/users');
        await waitFor(() => assert.ok(api.count('GET admin/users')));
        assert.equal(router.state.location.pathname, '/admin/users');
    });

test('account: the settings are for who manages it', async () => {
    for (const [role, isShown] of [
        ['user', false], ['manager', true], ['owner', true]
    ] as const) {
        signIn('user', role);
        await open('/account/padaria/members');
        await waitFor(() => {
            assert.ok(links().includes('/account/padaria/members'));
        });
        assert.equal(
            links().includes('/account/padaria/settings'), isShown, role
        );
        cleanup();
    }
});

test('account: one of someone else goes back to the list', async () => {
    signIn('user');
    const { id, name, email } = {
        id: 'ana', name: 'Ana', email: 'ana@test.local'
    };
    api.on('GET auth', ({ query }) => query.account
        ? { status: 403, body: { ok: false, message: 'not yours' } }
        : {
            body: {
                ok: true,
                user: { id, name, email, role: 'user', avatar_url: null }
            }
        });
    await open('/account/other/dashboard');
    await arrivesAt('/user/select-account');
    await screen.findByText('not yours');
});

test('logout: the session ends, and nothing of it stays', async () => {
    signIn('user');
    api.on('POST logout', {});
    await open('/user/select-account');
    fireEvent.click(
        await screen.findByRole('button', { name: i18n.t('nav.logout') })
    );
    await waitFor(() => {
        assert.equal(router.state.location.pathname, '/login');
    });
    assert.equal(api.count('POST logout'), 1);
    assert.equal(localStorage.getItem('user'), null);
});
