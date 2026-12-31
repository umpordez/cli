import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { RoleBadge } from '@/components/badges';
import { DataTable } from '@/components/data-table';
import { Field } from '@/components/field';
import { PageHeader } from '@/components/page';
import { RoleField } from '@/components/role-field';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import {
    useDeleteUser,
    useSaveUser,
    useUsers
} from '@/hooks/queries/use-users';
import { useConfirm } from '@/hooks/use-confirm';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { fieldErrors } from '@/lib/fetch-api';
import type { Role } from '@shared/role';
import type { UserWithAccounts } from '@shared/user';
import { formatDate } from '@/lib/utils';

const ROLES = ['user', 'admin'] as const;
const MAX_ACCOUNTS = 3;

export default function AdminUsersPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const paging = usePagedSearch();
    const { data, error, refetch } = useUsers(paging.filters);
    const remove = useDeleteUser();
    const [editing, setEditing] = useState<UserWithAccounts | 'new' | null>(null);

    const count = t('users.count', { count: data?.total ?? 0 });

    async function handleDelete({ id, name }: UserWithAccounts) {
        const ok = await confirm({
            title: t('users.deleteTitle'),
            description: t('users.deleteBody', { name }),
            confirmLabel: t('common.delete'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(id, {
                onSuccess: () => toast.success(t('users.deleted'))
            });
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader title={t('users.title')} subtitle={count}>
                <Button size="sm" onClick={() => setEditing('new')}>
                    <Plus />
                    {t('users.new')}
                </Button>
            </PageHeader>

            <DataTable
                paging={paging}
                data={data}
                error={error}
                onRetry={refetch}
                count={count}
                searchPlaceholder={t('users.search')}
                empty={t('users.empty')}
                columns={[
                    {
                        header: t('common.name'),
                        cell: user => (
                            <>
                                <p className="font-medium">{user.name}</p>
                                <p className="text-muted-foreground text-xs sm:hidden">
                                    {user.email}
                                </p>
                            </>
                        )
                    },
                    {
                        header: t('common.email'),
                        className: 'hidden sm:table-cell',
                        cell: user => user.email
                    },
                    {
                        header: t('users.role'),
                        cell: user => <RoleBadge role={user.role} />
                    },
                    {
                        header: t('users.accounts'),
                        className: 'hidden md:table-cell',
                        cell: user => <UserAccounts accounts={user.accounts} />
                    },
                    {
                        header: t('common.createdOn'),
                        className: 'hidden lg:table-cell',
                        cell: user => formatDate(user.utc_created_on)
                    },
                    {
                        header: t('common.actions'),
                        className: 'text-right w-24',
                        cell: user => (
                            <div className="flex justify-end gap-1">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    title={t('common.edit')}
                                    aria-label={t('common.edit')}
                                    onClick={() => setEditing(user)}
                                >
                                    <Pencil />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-destructive"
                                    title={t('common.delete')}
                                    aria-label={t('common.delete')}
                                    disabled={remove.isPending}
                                    onClick={() => void handleDelete(user)}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        )
                    }
                ]}
            />

            <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
                {editing && (
                    <UserForm
                        user={editing === 'new' ? null : editing}
                        onClose={() => setEditing(null)}
                    />
                )}
            </Dialog>
        </div>
    );
}

function UserAccounts({ accounts }: { accounts: UserWithAccounts['accounts'] }) {
    const { t } = useTranslation();

    if (!accounts.length) {
        return (
            <span className="text-muted-foreground text-xs">
                {t('users.noAccounts')}
            </span>
        );
    }

    return (
        <div className="flex flex-wrap gap-1 text-xs">
            {accounts.slice(0, MAX_ACCOUNTS).map(({ id, name, role }) => (
                <span
                    key={id}
                    className="px-2 py-0.5 rounded-md bg-muted"
                    title={`${name} (${t(`roles.${role}`)})`}
                >
                    {name}
                </span>
            ))}
            {accounts.length > MAX_ACCOUNTS && (
                <span className="text-muted-foreground">
                    +{accounts.length - MAX_ACCOUNTS}
                </span>
            )}
        </div>
    );
}

function UserForm({ user, onClose }: {
    user: UserWithAccounts | null;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const save = useSaveUser();
    const errors = fieldErrors(save.error);
    const [name, setName] = useState(user?.name ?? '');
    const [email, setEmail] = useState(user?.email ?? '');
    const [role, setRole] = useState<Role>(user?.role ?? 'user');
    const [password, setPassword] = useState('');

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate({
            id: user?.id,
            name,
            email,
            role,
            password: password || undefined
        }, {
            onSuccess: () => {
                toast.success(t(user ? 'users.updated' : 'users.created'));
                onClose();
            }
        });
    }

    return (
        <DialogContent className="max-w-md" aria-describedby={undefined}>
            <DialogHeader>
                <DialogTitle>{t(user ? 'users.edit' : 'users.new')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
                <Field
                    label={t('common.name')}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    error={errors.name}
                    required
                />
                <Field
                    label={t('common.email')}
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    error={errors.email}
                    required
                />
                <RoleField
                    label={t('users.role')}
                    roles={ROLES}
                    value={role}
                    onChange={setRole}
                />
                <Field
                    label={t(user ? 'users.newPassword' : 'common.password')}
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    hint={t(user ? 'users.keepPassword' : 'common.passwordHint')}
                    error={errors.password}
                    minLength={8}
                    required={!user}
                />
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={save.isPending}>
                        {t(save.isPending ? 'common.saving' : 'common.save')}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}
