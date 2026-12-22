import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, LayoutDashboard, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/components/app-shell';
import { Spinner } from '@/components/spinner';
import { UserProvider, useUser } from '@/hooks/use-user';
import { loginUrl } from '@/lib/return-to';

function AdminLayoutInner() {
    const { t } = useTranslation();
    const { user, loading } = useUser();
    const navigate = useNavigate();
    const allowed = user?.role === 'admin';

    useEffect(() => {
        if (loading || allowed) {
            return;
        }
        // Signed in but not an admin: a login would change nothing.
        navigate(user ? '/user/select-account' : loginUrl(), {
            replace: true
        });
    }, [user, allowed, loading, navigate]);

    if (loading || !allowed) {
        return <Spinner />;
    }

    return (
        <AppShell
            brand={{
                icon: '{{PROJECT_NAME_INITIAL}}',
                title: '{{PROJECT_NAME}}',
                subtitle: t('nav.administration'),
                href: '/admin/dashboard'
            }}
            sections={[
                {
                    title: t('nav.main'),
                    items: [{
                        label: t('nav.dashboard'),
                        href: '/admin/dashboard',
                        icon: LayoutDashboard
                    }]
                },
                {
                    title: t('nav.records'),
                    items: [
                        { label: t('nav.users'), href: '/admin/users', icon: Users },
                        {
                            label: t('nav.accounts'),
                            href: '/admin/accounts',
                            icon: Building2
                        }
                    ]
                }
            ]}
        />
    );
}

export default function AdminLayout() {
    return (
        <UserProvider>
            <AdminLayoutInner />
        </UserProvider>
    );
}
