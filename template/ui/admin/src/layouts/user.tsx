import { useEffect } from 'react';
import { Outlet, useNavigate, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageMenu } from '@/components/language-menu';
import { Spinner } from '@/components/spinner';
import { UserProvider, useUser } from '@/hooks/use-user';
import { ThemeToggle } from '@/components/theme-toggle';
import { loginUrl } from '@/lib/return-to';
import {
    Building2,
    UserCircle,
    LogOut,
    Shield
} from 'lucide-react';

function UserLayoutInner() {
    const { t } = useTranslation();
    const { user, loading, logout } = useUser();
    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        if (!loading && !user) {
            void navigate(loginUrl(), { replace: true });
        }
    }, [user, loading, navigate]);

    if (loading) {
        return <Spinner />;
    }

    if (!user) {
        return null;
    }

    const navItems = [
        { label: t('nav.accounts'), href: '/user/select-account', icon: Building2 },
        { label: t('nav.profile'), href: '/user/profile', icon: UserCircle }
    ];

    return (
        <div className="min-h-screen bg-background">
            <header className="border-b bg-background sticky top-0 z-10">
                <div className="container mx-auto px-4 h-14 flex items-center justify-between gap-2">
                    <Link
                        to="/user/select-account"
                        className="flex min-w-0 items-center gap-2 text-lg font-semibold hover:opacity-80 transition-opacity"
                    >
                        <img src="/logo.svg" alt="" className="h-7 w-7 shrink-0" />
                        <span className="truncate">{'{{PROJECT_NAME}}'}</span>
                    </Link>

                    <nav className="flex shrink-0 items-center gap-1">
                        {navItems.map((item) => {
                            const Icon = item.icon;
                            const isActive = location.pathname === item.href;
                            return (
                                <Link
                                    key={item.href}
                                    to={item.href}
                                    aria-label={item.label}
                                    aria-current={isActive ? 'page' : undefined}
                                    className={`flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-md text-sm transition-colors ${
                                        isActive
                                            ? 'bg-accent text-accent-foreground font-medium'
                                            : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                                    }`}
                                >
                                    <Icon className="h-4 w-4" aria-hidden="true" />
                                    <span className="hidden sm:inline">{item.label}</span>
                                </Link>
                            );
                        })}

                        {user.role === 'admin' && (
                            <Link
                                to="/admin/dashboard"
                                aria-label={t('nav.administration')}
                                className="flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                            >
                                <Shield className="h-4 w-4" aria-hidden="true" />
                                <span className="hidden sm:inline">{t('nav.administration')}</span>
                            </Link>
                        )}

                        <div className="hidden sm:block w-px h-6 bg-border mx-1" />

                        <LanguageMenu />
                        <ThemeToggle />

                        <button
                            type="button"
                            onClick={() => void logout()}
                            className="flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                            aria-label={t('nav.logout')}
                        >
                            <LogOut className="h-4 w-4" aria-hidden="true" />
                            <span className="hidden sm:inline">{t('nav.logout')}</span>
                        </button>
                    </nav>
                </div>
            </header>
            <main className="container mx-auto px-4 py-6">
                <Outlet />
            </main>
        </div>
    );
}

export default function UserLayout() {
    return (
        <UserProvider>
            <UserLayoutInner />
        </UserProvider>
    );
}
