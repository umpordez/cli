import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight, SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusDot } from '@/components/badges';
import { SearchInput } from '@/components/data-table';
import { EmptyState, ErrorState, PageHeader } from '@/components/page';
import { Skeleton } from '@/components/ui/skeleton';
import { useUserAccounts } from '@/hooks/queries/use-auth';
import { useUser } from '@/hooks/use-user';

export default function SelectAccountPage() {
    const { t } = useTranslation();
    const { user } = useUser();
    const { data: accounts, error, refetch } = useUserAccounts();
    const [search, setSearch] = useState('');

    const filtered = accounts?.filter(({ account }) =>
        account.name.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="max-w-lg mx-auto space-y-6">
            <PageHeader
                title={t('selectAccount.hello', { name: user?.name })}
                subtitle={!!accounts?.length && t('selectAccount.subtitle')}
            />

            {accounts && accounts.length > 3 && (
                <SearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder={t('selectAccount.search')}
                />
            )}

            <div className="space-y-2">
                {!accounts && !error && [1, 2, 3].map(i => (
                    <Skeleton key={i} className="h-16" />
                ))}
                {!accounts && error && (
                    <ErrorState error={error} onRetry={refetch} />
                )}
                {filtered?.map(({ account, role }) => (
                    <Link
                        key={account.id}
                        to={`/account/${account.id}`}
                        className="flex items-center gap-4 p-4 rounded-lg border hover:bg-accent transition-colors"
                    >
                        <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                            <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                                <p className="font-medium truncate">{account.name}</p>
                                <StatusDot status={account.status} />
                            </div>
                            <p className="text-sm text-muted-foreground">
                                {t(`roles.${role}`)}
                            </p>
                        </div>
                        <ChevronRight
                            aria-hidden="true"
                            className="h-4 w-4 text-muted-foreground shrink-0"
                        />
                    </Link>
                ))}
                {filtered?.length === 0 && (search ? (
                    <EmptyState icon={SearchX} title={t('common.noResults')} />
                ) : (
                    <EmptyState
                        icon={Building2}
                        title={t('selectAccount.empty')}
                        description={t('selectAccount.emptyHint')}
                    />
                ))}
            </div>
        </div>
    );
}
