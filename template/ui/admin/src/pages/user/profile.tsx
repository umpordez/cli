import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
    Building2,
    Camera,
    ChevronRight,
    Loader2,
    Lock,
    Trash2,
    UserCircle
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { StatusDot } from '@/components/badges';
import { Field } from '@/components/field';
import { ErrorState, PageHeader, Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
    useChangePassword,
    useDeleteAvatar,
    useUpdateProfile,
    useUploadAvatar,
    useUserAccounts
} from '@/hooks/queries/use-auth';
import { useUser } from '@/hooks/use-user';
//: if mcpServer server
import { McpTokensSection } from './mcp-tokens';
//: end

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export default function ProfilePage() {
    const { t } = useTranslation();
    return (
        <div className="max-w-lg mx-auto space-y-8">
            <PageHeader
                title={t('profile.title')}
                subtitle={t('profile.subtitle')}
            />
            <PhotoSection />
            <PersonalSection />
            <AccountsSection />
            <PasswordSection />
            //: if mcpServer server
            <McpTokensSection />
            //: end
        </div>
    );
}

function PhotoSection() {
    const { t } = useTranslation();
    const { user, loadUser } = useUser();
    const upload = useUploadAvatar();
    const remove = useDeleteAvatar();
    const input = useRef<HTMLInputElement>(null);
    const busy = upload.isPending || remove.isPending;

    function done(message: string) {
        toast.success(message);
        void loadUser();
    }

    function handleChange(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) {
            return;
        }
        if (file.size > MAX_PHOTO_BYTES) {
            toast.error(t('profile.photoTooBig'));
            return;
        }
        upload.mutate(file, { onSuccess: () => done(t('profile.photoUpdated')) });
    }

    return (
        <Section title={t('profile.photo')} icon={Camera} color="green">
            <div className="p-4 flex flex-wrap items-center gap-4">
                <div className="relative h-20 w-20 shrink-0 rounded-full overflow-hidden border-2 border-muted bg-primary/10 flex items-center justify-center">
                    {user?.avatar_url ? (
                        <img
                            src={user.avatar_url}
                            alt={user.name}
                            className="h-full w-full object-cover"
                        />
                    ) : (
                        <span className="text-2xl font-bold text-primary">
                            {user?.name.charAt(0).toUpperCase()}
                        </span>
                    )}
                    {busy && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <Loader2 className="h-6 w-6 text-white animate-spin" />
                        </div>
                    )}
                </div>
                <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => input.current?.click()}
                        >
                            {t(user?.avatar_url
                                ? 'profile.photoChange'
                                : 'profile.photoUpload')}
                        </Button>
                        {user?.avatar_url && (
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => remove.mutate(undefined, {
                                    onSuccess: () => done(t('profile.photoRemoved'))
                                })}
                            >
                                <Trash2 />
                                {t('common.remove')}
                            </Button>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {t('profile.photoHint')}
                    </p>
                </div>
                <input
                    ref={input}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label={t('profile.photo')}
                    className="hidden"
                    onChange={handleChange}
                />
            </div>
        </Section>
    );
}

function PersonalSection() {
    const { t } = useTranslation();
    const { user, loadUser } = useUser();
    const update = useUpdateProfile();
    const [name, setName] = useState(user?.name ?? '');
    const [email, setEmail] = useState(user?.email ?? '');
    const [password, setPassword] = useState('');
    const changesEmail = !!user && email.trim() !== user.email;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        update.mutate({
            name,
            email,
            ...(changesEmail && { current_password: password })
        }, {
            onSuccess: () => {
                toast.success(t('profile.updated'));
                setPassword('');
                void loadUser();
            }
        });
    }

    return (
        <Section title={t('profile.personal')} icon={UserCircle} color="blue">
            <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <Field
                    label={t('common.name')}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    required
                />
                <Field
                    label={t('common.email')}
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                />
                {changesEmail && (
                    <Field
                        label={t('profile.currentPassword')}
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        hint={t('profile.emailNeedsPassword')}
                        required
                    />
                )}
                <div className="flex justify-end">
                    <Button type="submit" disabled={update.isPending}>
                        {t(update.isPending ? 'common.saving' : 'common.save')}
                    </Button>
                </div>
            </form>
        </Section>
    );
}

function AccountsSection() {
    const { t } = useTranslation();
    const { data: accounts, error, refetch } = useUserAccounts();

    return (
        <Section
            title={t('profile.accounts')}
            subtitle={t('profile.accountsHint')}
            icon={Building2}
            color="purple"
        >
            <div className="divide-y">
                {!accounts && !error && <Skeleton className="h-10 m-4" />}
                {!accounts && error && (
                    <ErrorState bare error={error} onRetry={refetch} />
                )}
                {accounts?.map(({ account, role }) => (
                    <Link
                        key={account.id}
                        to={`/account/${account.id}`}
                        className="flex items-center gap-2 p-4 hover:bg-accent transition-colors"
                    >
                        <StatusDot status={account.status} />
                        <span className="text-sm font-medium truncate flex-1">
                            {account.name}
                        </span>
                        <span className="text-xs text-muted-foreground shrink-0">
                            {t(`roles.${role}`)}
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </Link>
                ))}
                {accounts?.length === 0 && (
                    <p className="p-4 text-center text-sm text-muted-foreground">
                        {t('selectAccount.empty')}
                    </p>
                )}
            </div>
        </Section>
    );
}

function PasswordSection() {
    const { t } = useTranslation();
    const change = useChangePassword();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        change.mutate({ current_password: current, new_password: next }, {
            onSuccess: () => {
                toast.success(t('profile.passwordChanged'));
                setCurrent('');
                setNext('');
            }
        });
    }

    return (
        <Section title={t('profile.changePassword')} icon={Lock} color="amber">
            <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <Field
                    label={t('profile.currentPassword')}
                    type="password"
                    autoComplete="current-password"
                    value={current}
                    onChange={e => setCurrent(e.target.value)}
                    required
                />
                <Field
                    label={t('profile.newPassword')}
                    type="password"
                    autoComplete="new-password"
                    value={next}
                    onChange={e => setNext(e.target.value)}
                    hint={t('common.passwordHint')}
                    minLength={8}
                    required
                />
                <div className="flex justify-end">
                    <Button type="submit" disabled={change.isPending}>
                        {t(change.isPending
                            ? 'common.saving'
                            : 'profile.changePassword')}
                    </Button>
                </div>
            </form>
        </Section>
    );
}
