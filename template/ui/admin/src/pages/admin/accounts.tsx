import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useAccounts } from '@/hooks/queries/use-accounts';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { formatDate } from '@/lib/utils';

export default function AdminAccountsPage() {
    const { t } = useTranslation();
    const paging = usePagedSearch();
    const { data, error, refetch } = useAccounts(paging.filters);
    const count = t('accounts.count', { count: data?.total ?? 0 });

    return (
        <div className="space-y-6">
            <PageHeader title={t('accounts.title')} subtitle={count} />
            <DataTable
                paging={paging}
                data={data}
                error={error}
                onRetry={refetch}
                count={count}
                searchPlaceholder={t('accounts.search')}
                empty={t('accounts.empty')}
                columns={[
                    {
                        header: t('common.name'),
                        className: 'font-medium',
                        cell: account => account.name
                    },
                    {
                        header: t('accounts.status'),
                        cell: account => <StatusBadge status={account.status} />
                    },
                    {
                        header: t('common.createdOn'),
                        className: 'hidden sm:table-cell',
                        cell: account => formatDate(account.utc_created_on)
                    },
                    {
                        header: t('accounts.open'),
                        className: 'text-right w-20',
                        cell: account => (
                            <Button variant="ghost" size="icon" asChild>
                                <a
                                    href={`/account/${account.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={t('accounts.open')}
                                    aria-label={t('accounts.open')}
                                >
                                    <ExternalLink />
                                </a>
                            </Button>
                        )
                    }
                ]}
            />
        </div>
    );
}
