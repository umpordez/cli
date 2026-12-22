import type { ComponentType } from 'react';
import {
    createBrowserRouter,
    Outlet,
    useNavigation,
    type RouteObject
} from 'react-router-dom';
import { RouteError } from '@/components/route-error';
import { LoadingBar, Spinner } from '@/components/spinner';
import ErrorPage from '@/pages/public/error';

type Load = () => Promise<{ default: ComponentType }>;

// Each layout and page is its own file in the build, downloaded when
// someone first goes there: the login doesn't wait for the dashboards.
function lazy(load: Load): RouteObject['lazy'] {
    return async () => ({ Component: (await load()).default });
}

const page = (path: string, load: Load): RouteObject =>
    ({ path, lazy: lazy(load) });

// Around every route: says a page is on its way while it downloads.
function Root() {
    const { state } = useNavigation();
    return (
        <>
            {state === 'loading' && <LoadingBar />}
            <Outlet />
        </>
    );
}

/**
 * A layout and its pages. `home` also answers at the layout's own
 * address. A page that breaks says so inside the layout, with the menu
 * still there.
 */
function section(
    path: string,
    layout: Load,
    home: Load,
    pages: RouteObject[]
): RouteObject {
    return {
        path,
        lazy: lazy(layout),
        children: [{
            errorElement: <RouteError />,
            children: [{ index: true, lazy: lazy(home) }, ...pages]
        }]
    };
}

const login: Load = () => import('@/pages/public/login');
const selectAccount: Load = () => import('@/pages/user/select-account');
const adminDashboard: Load = () => import('@/pages/admin/dashboard');
const accountDashboard: Load = () => import('@/pages/account/dashboard');

export const router = createBrowserRouter([{
    element: <Root />,
    // Whole screen, for a layout that broke.
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <Spinner />,
    children: [
        section('/', () => import('@/layouts/public'), login, [
            page('login', login),
            page('signup', () => import('@/pages/public/signup')),
            page(
                'forgot-password',
                () => import('@/pages/public/forgot-password')
            ),
            page(
                'recover/:token',
                () => import('@/pages/public/reset-password')
            )
        ]),
        section('/user', () => import('@/layouts/user'), selectAccount, [
            page('select-account', selectAccount),
            page('profile', () => import('@/pages/user/profile'))
        ]),
        section('/admin', () => import('@/layouts/admin'), adminDashboard, [
            page('dashboard', adminDashboard),
            page('users', () => import('@/pages/admin/users')),
            page('accounts', () => import('@/pages/admin/accounts'))
        ]),
        section(
            '/account/:accountId',
            () => import('@/layouts/account'),
            accountDashboard,
            [
                page('dashboard', accountDashboard),
                page('members', () => import('@/pages/account/members')),
                page('settings', () => import('@/pages/account/settings'))
            ]
        ),
        { path: '*', element: <ErrorPage /> }
    ]
}]);
