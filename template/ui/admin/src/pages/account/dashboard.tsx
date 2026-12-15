import { Building2, Shield, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BarChart } from '@/components/bar-chart';
import { PageHeader, StatCard } from '@/components/page';
import { useAccountDashboard } from '@/hooks/queries/use-dashboard';
import { useAccountContext } from '@/layouts/account';

export default function AccountDashboardPage() {
    const { t } = useTranslation();
    const { account, role } = useAccountContext();
    const { data } = useAccountDashboard(account.id);

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('dashboard.title')}
                subtitle={t('dashboard.accountSubtitle', { name: account.name })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label={t('dashboard.account')} icon={Building2} color="blue">
                    <p className="text-lg font-semibold">{account.name}</p>
                </StatCard>
                <StatCard label={t('dashboard.yourRole')} icon={Shield} color="purple">
                    <p className="text-lg font-semibold">{t(`roles.${role}`)}</p>
                </StatCard>
                <StatCard label={t('dashboard.members')} icon={Users} color="green">
                    <p className="text-3xl font-bold">{data?.stats.members ?? '...'}</p>
                </StatCard>
            </div>

            <BarChart
                data={data?.membersByDay ?? []}
                title={t('dashboard.newMembers')}
                unit={count => t('dashboard.newMembersCount', { count })}
            />
        </div>
    );
}
