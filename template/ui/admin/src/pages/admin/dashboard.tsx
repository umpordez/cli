import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '@/components/badges';
import { BarChart } from '@/components/bar-chart';
import { PageHeader, Section, StatCard } from '@/components/page';
import { useAdminDashboard } from '@/hooks/queries/use-dashboard';
import { formatDate } from '@/lib/utils';

export default function AdminDashboardPage() {
    const { t } = useTranslation();
    const { data } = useAdminDashboard();

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('dashboard.title')}
                subtitle={t('dashboard.adminSubtitle')}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Link to="/admin/users">
                    <StatCard label={t('dashboard.totalUsers')} icon={Users} color="blue">
                        <p className="text-3xl font-bold">{data?.stats.users ?? '...'}</p>
                    </StatCard>
                </Link>
                <Link to="/admin/accounts">
                    <StatCard
                        label={t('dashboard.totalAccounts')}
                        icon={Building2}
                        color="green"
                    >
                        <p className="text-3xl font-bold">{data?.stats.accounts ?? '...'}</p>
                    </StatCard>
                </Link>
            </div>

            <BarChart
                data={data?.usersByDay ?? []}
                title={t('dashboard.newUsers')}
                unit={count => t('dashboard.newUsersCount', { count })}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <RecentList
                    title={t('dashboard.recentUsers')}
                    href="/admin/users"
                    empty={t('dashboard.noUsers')}
                    rows={data?.recentUsers}
                    detail={user => user.email}
                />
                <RecentList
                    title={t('dashboard.recentAccounts')}
                    href="/admin/accounts"
                    empty={t('dashboard.noAccounts')}
                    rows={data?.recentAccounts}
                    detail={account => <StatusBadge status={account.status} />}
                />
            </div>
        </div>
    );
}

interface RecentRow {
    id: string;
    name: string;
    utc_created_on: string;
}

function RecentList<T extends RecentRow>({ title, href, empty, rows, detail }: {
    title: string;
    href: string;
    empty: string;
    rows: T[] | undefined;
    detail: (row: T) => ReactNode;
}) {
    const { t } = useTranslation();
    const seeAll = (
        <Link
            to={href}
            className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
        >
            {t('dashboard.seeAll')}
            <ArrowRight className="h-3 w-3" />
        </Link>
    );

    return (
        <Section title={title} action={seeAll}>
            <div className="divide-y">
                {rows?.map(row => (
                    <div key={row.id} className="p-3 flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-medium text-primary shrink-0">
                            {row.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{row.name}</p>
                            <div className="text-xs text-muted-foreground truncate">
                                {detail(row)}
                            </div>
                        </div>
                        <span className="text-xs text-muted-foreground shrink-0">
                            {formatDate(row.utc_created_on)}
                        </span>
                    </div>
                ))}
                {rows?.length === 0 && (
                    <p className="p-4 text-sm text-muted-foreground text-center">{empty}</p>
                )}
            </div>
        </Section>
    );
}
