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
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import {
    useAddMember,
    useMembers,
    useRemoveMember,
    useUpdateMemberRole,
    type Member
} from '@/hooks/queries/use-members';
import { useConfirm } from '@/hooks/use-confirm';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { useAccountContext } from '@/layouts/account';
import { fieldErrors } from '@/lib/fetch-api';
import type { Role } from '@/lib/types';
import { formatDate } from '@/lib/utils';

/** Roles the signed-in user can give: only owners make owners. */
function useAssignableRoles(): Role[] {
    const { role } = useAccountContext();
    return role === 'manager'
        ? ['user', 'manager']
        : ['user', 'manager', 'owner'];
}

export default function AccountMembersPage() {
    const { t } = useTranslation();
    const { account, role } = useAccountContext();
    const canManage = role !== 'user';
    const confirm = useConfirm();
    const paging = usePagedSearch();
    const { data, error, refetch } = useMembers(
        account.id, paging.filters
    );
    const remove = useRemoveMember(account.id);
    const [adding, setAdding] = useState(false);
    const [editing, setEditing] = useState<Member | null>(null);

    function canEdit(member: Member) {
        return canManage
            && (member.role !== 'owner' || role !== 'manager');
    }

    const count = t('users.count', { count: data?.total ?? 0 });

    async function handleRemove({ id, name }: Member) {
        const ok = await confirm({
            title: t('members.removeTitle'),
            description: t('members.removeBody', { name }),
            confirmLabel: t('common.remove'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(id, {
                onSuccess: () => toast.success(t('members.removed'))
            });
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader title={t('users.title')} subtitle={count}>
                {canManage && (
                    <Button size="sm" onClick={() => setAdding(true)}>
                        <Plus />
                        {t('members.add')}
                    </Button>
                )}
            </PageHeader>

            <DataTable
                paging={paging}
                data={data}
                error={error}
                onRetry={refetch}
                count={count}
                searchPlaceholder={t('users.search')}
                empty={t('members.empty')}
                columns={[
                    {
                        header: t('common.name'),
                        cell: member => (
                            <>
                                <p className="font-medium">{member.name}</p>
                                <p className="text-muted-foreground text-xs sm:hidden">
                                    {member.email}
                                </p>
                            </>
                        )
                    },
                    {
                        header: t('common.email'),
                        className: 'hidden sm:table-cell',
                        cell: member => member.email
                    },
                    {
                        header: t('members.role'),
                        cell: member => <RoleBadge role={member.role} />
                    },
                    {
                        header: t('members.since'),
                        className: 'hidden md:table-cell',
                        cell: member => formatDate(member.utc_created_on)
                    },
                    {
                        header: t('common.actions'),
                        className: 'text-right w-24',
                        cell: member => canEdit(member) && (
                            <div className="flex justify-end gap-1">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    title={t('members.changeRole')}
                                    aria-label={t('members.changeRole')}
                                    onClick={() => setEditing(member)}
                                >
                                    <Pencil />
                                </Button>
                                {member.role !== 'owner' && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-destructive"
                                        title={t('common.remove')}
                                        aria-label={t('common.remove')}
                                        disabled={remove.isPending}
                                        onClick={() => handleRemove(member)}
                                    >
                                        <Trash2 />
                                    </Button>
                                )}
                            </div>
                        )
                    }
                ]}
            />

            <Dialog open={adding} onOpenChange={setAdding}>
                <AddMemberForm
                    accountId={account.id}
                    onClose={() => setAdding(false)}
                />
            </Dialog>
            <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
                {editing && (
                    <EditRoleForm
                        accountId={account.id}
                        member={editing}
                        onClose={() => setEditing(null)}
                    />
                )}
            </Dialog>
        </div>
    );
}

// The forms mount with their dialog, so they always start clean.

function AddMemberForm({ accountId, onClose }: {
    accountId: string;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const roles = useAssignableRoles();
    const add = useAddMember(accountId);
    const errors = fieldErrors(add.error);
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<Role>('user');
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        add.mutate({
            email,
            role,
            name: name || undefined,
            password: password || undefined
        }, {
            onSuccess: () => {
                toast.success(t('members.added'));
                onClose();
            }
        });
    }

    return (
        <DialogContent className="max-w-md">
            <DialogHeader>
                <DialogTitle>{t('members.add')}</DialogTitle>
                <DialogDescription>{t('members.addHint')}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
                <Field
                    label={t('common.email')}
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    error={errors.email}
                    required
                    autoFocus
                />
                <RoleField
                    label={t('members.role')}
                    roles={roles}
                    value={role}
                    onChange={setRole}
                />
                <div className="rounded-lg border border-dashed p-3 space-y-3">
                    <p className="text-xs text-muted-foreground">
                        {t('members.newUserHint')}
                    </p>
                    <Field
                        label={t('common.name')}
                        value={name}
                        onChange={e => setName(e.target.value)}
                        error={errors.name}
                    />
                    <Field
                        label={t('common.password')}
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        hint={t('common.passwordHint')}
                        error={errors.password}
                        minLength={6}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={add.isPending}>
                        {t(add.isPending ? 'members.adding' : 'members.add')}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}

function EditRoleForm({ accountId, member, onClose }: {
    accountId: string;
    member: Member;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const roles = useAssignableRoles();
    const update = useUpdateMemberRole(accountId);
    const [role, setRole] = useState(member.role);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        update.mutate({ userId: member.id, role }, {
            onSuccess: () => {
                toast.success(t('members.roleUpdated'));
                onClose();
            }
        });
    }

    return (
        <DialogContent className="max-w-sm">
            <DialogHeader>
                <DialogTitle>{t('members.changeRole')}</DialogTitle>
                <DialogDescription>
                    {t('members.changeRoleOf', { name: member.name })}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
                <RoleField
                    label={t('members.role')}
                    roles={roles}
                    value={role}
                    onChange={setRole}
                />
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={update.isPending}>
                        {t(update.isPending ? 'common.saving' : 'common.save')}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}
