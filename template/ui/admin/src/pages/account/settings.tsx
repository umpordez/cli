import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertOctagon, Settings, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import { PageHeader, Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from '@/components/ui/dialog';
import {
    useDeleteAccount,
    useUpdateAccountSettings
} from '@/hooks/queries/use-accounts';
import { useAccountContext } from '@/layouts/account';

export default function AccountSettingsPage() {
    const { t } = useTranslation();
    const { account, role, reload } = useAccountContext();
    const update = useUpdateAccountSettings(account.id);
    const [name, setName] = useState(account.name);

    function saveSettings(e: FormEvent) {
        e.preventDefault();
        update.mutate({ name }, {
            onSuccess: () => {
                toast.success(t('settings.saved'));
                void reload();
            }
        });
    }

    return (
        <div className="space-y-6 max-w-2xl">
            <PageHeader
                title={t('settings.title')}
                subtitle={t('settings.subtitle')}
            />

            <Section
                title={t('settings.basics')}
                subtitle={t('settings.basicsHint')}
                icon={Settings}
            >
                <form onSubmit={saveSettings} className="p-4 space-y-4">
                    <Field
                        label={t('settings.accountName')}
                        value={name}
                        onChange={e => setName(e.target.value)}
                        required
                    />
                    <div className="flex justify-end">
                        <Button type="submit" disabled={update.isPending}>
                            {t(update.isPending ? 'common.saving' : 'common.save')}
                        </Button>
                    </div>
                </form>
            </Section>

            {(role === 'owner' || role === 'admin') && <DangerZone />}
        </div>
    );
}

function DangerZone() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { account } = useAccountContext();
    const remove = useDeleteAccount(account.id);
    const [typed, setTyped] = useState('');

    function deleteAccount(e: FormEvent) {
        e.preventDefault();
        remove.mutate(undefined, {
            onSuccess: () => {
                toast.success(t('settings.deleted'));
                void navigate('/user/select-account');
            }
        });
    }

    return (
        <div className="rounded-lg border-2 border-destructive/30 bg-destructive/5 p-4 space-y-4">
            <div>
                <h2 className="text-lg font-semibold flex items-center gap-2 text-destructive">
                    <AlertOctagon className="h-5 w-5" aria-hidden="true" />
                    {t('settings.dangerZone')}
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                    {t('settings.dangerHint')}
                </p>
            </div>
            <div className="p-4 rounded-lg border border-destructive/20 bg-background flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h3 className="font-medium text-destructive">
                        {t('settings.deleteTitle')}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        {t('settings.deleteHint')}
                    </p>
                </div>
                <Dialog onOpenChange={() => setTyped('')}>
                    <DialogTrigger asChild>
                        <Button variant="destructive" className="shrink-0">
                            <Trash2 />
                            {t('settings.deleteButton')}
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>{t('settings.deleteTitle')}</DialogTitle>
                            <DialogDescription>
                                {t('settings.deleteHint')}
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={deleteAccount} className="space-y-4">
                            <Field
                                label={t('settings.typeToConfirm', { name: account.name })}
                                value={typed}
                                onChange={e => setTyped(e.target.value)}
                                autoComplete="off"
                                autoFocus
                            />
                            <DialogFooter>
                                <Button
                                    type="submit"
                                    variant="destructive"
                                    disabled={typed !== account.name || remove.isPending}
                                >
                                    {t(remove.isPending
                                        ? 'settings.deleting'
                                        : 'settings.deleteForever')}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
}
