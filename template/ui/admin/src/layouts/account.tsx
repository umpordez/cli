import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Home, LayoutDashboard, Settings, Shield, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell, type NavSection } from '@/components/app-shell';
import { Spinner } from '@/components/spinner';
import { UserProvider, useUser } from '@/hooks/use-user';
import fetchApi from '@/lib/fetch-api';
import { showError } from '@/lib/query-client';
import { loginUrl } from '@/lib/return-to';
import type { Account, Role } from '@/lib/types';

interface AccountContextType {
    account: Account;
    /** Role of the signed-in user in this account. */
    role: Role;
    reload: () => Promise<void>;
}

const AccountContext = createContext<AccountContextType | null>(null);

export function useAccountContext(): AccountContextType {
    const context = useContext(AccountContext);
    if (!context) {
        throw new Error('useAccountContext must be used within AccountLayout');
    }
    return context;
}

function AccountLayoutInner() {
    const { t } = useTranslation();
    const { user, loading } = useUser();
    const { accountId = '' } = useParams();
    const navigate = useNavigate();
    const [current, setCurrent] = useState<{
        account: Account;
        role: Role;
    } | null>(null);

    const reload = useCallback(async () => {
        try {
            const { account, role } = await fetchApi<{
                account: Account;
                role: Role;
            }>('auth', { account: accountId });
            setCurrent({ account, role });
            localStorage.setItem('lastAccountId', accountId);
        } catch (err) {
            showError(err);
            navigate('/user/select-account');
        }
    }, [accountId, navigate]);

    const userId = user?.id;
    useEffect(() => {
        if (userId) {
            void reload();
        } else if (!loading) {
            navigate(loginUrl(), { replace: true });
        }
    }, [userId, loading, reload, navigate]);

    if (!user || current?.account.id !== accountId) {
        return <Spinner />;
    }

    const base = `/account/${accountId}`;
    const sections: NavSection[] = [
        {
            title: t('nav.main'),
            items: [
                {
                    label: t('nav.dashboard'),
                    href: `${base}/dashboard`,
                    icon: LayoutDashboard
                },
                { label: t('nav.users'), href: `${base}/members`, icon: Users }
            ]
        }
    ];
    if (current.role !== 'user') {
        sections[0].items.push({
            label: t('nav.settings'),
            href: `${base}/settings`,
            icon: Settings
        });
    }
    if (user.role === 'admin') {
        sections.push({
            title: t('nav.system'),
            items: [{
                label: t('nav.administration'),
                href: '/admin/dashboard',
                icon: Shield
            }]
        });
    }

    return (
        <AccountContext.Provider value={{ ...current, reload }}>
            <AppShell
                brand={{
                    icon: <Home className="h-4 w-4" />,
                    title: current.account.name,
                    subtitle: t(`roles.${current.role}`),
                    href: '/user/select-account'
                }}
                sections={sections}
            />
        </AccountContext.Provider>
    );
}

export default function AccountLayout() {
    return (
        <UserProvider>
            <AccountLayoutInner />
        </UserProvider>
    );
}
