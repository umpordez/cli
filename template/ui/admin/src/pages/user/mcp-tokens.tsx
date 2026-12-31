import { useId, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field, SelectField } from '@/components/field';
import { EmptyState, ErrorState, Section } from '@/components/page';
import { Badge } from '@/components/ui/badge';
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
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
    useCreateMcpToken,
    useMcpTokens,
    useRevokeMcpToken
} from '@/hooks/queries/use-mcp-tokens';
import { useConfirm } from '@/hooks/use-confirm';
import { MCP_URL } from '@/lib/config';
import { fieldErrors } from '@/lib/fetch-api';
import { formatAgo, formatDate } from '@/lib/utils';
import type { McpToken } from '@shared/mcp-token';

const LIFETIMES = { '30': 30, '90': 90, '365': 365 } as const;

type Lifetime = keyof typeof LIFETIMES;

const LIFETIME_OPTIONS: Lifetime[] = ['30', '90', '365'];

export function McpTokensSection() {
    const { t } = useTranslation();
    const { data: tokens, error, refetch } = useMcpTokens();
    const [creating, setCreating] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);

    function close() {
        setCreating(false);
        setSecret(null);
    }

    return (
        <Dialog
            open={creating || !!secret}
            onOpenChange={open => open ? setCreating(true) : close()}
        >
            <Section
                title={t('mcpTokens.title')}
                subtitle={t('mcpTokens.subtitle')}
                icon={KeyRound}
                action={(
                    <DialogTrigger asChild>
                        <Button size="sm">
                            <Plus />
                            {t('mcpTokens.new')}
                        </Button>
                    </DialogTrigger>
                )}
            >
                {!tokens && !error && <Skeleton className="h-10 m-4" />}
                {!tokens && error && (
                    <ErrorState bare error={error} onRetry={refetch} />
                )}
                {tokens?.length === 0 && (
                    <EmptyState
                        bare
                        icon={KeyRound}
                        title={t('mcpTokens.empty')}
                        description={t('mcpTokens.emptyHint')}
                    />
                )}
                {!!tokens?.length && (
                    <ul className="divide-y">
                        {tokens.map(token => (
                            <TokenRow key={token.id} token={token} />
                        ))}
                    </ul>
                )}
            </Section>
            {(creating || secret) && (
                <DialogContent
                    className="max-w-md"
                    onInteractOutside={e => secret && e.preventDefault()}
                >
                    {secret
                        ? <NewSecret secret={secret} onClose={close} />
                        : <CreateForm onSecret={setSecret} onClose={close} />}
                </DialogContent>
            )}
        </Dialog>
    );
}

function TokenRow({ token }: { token: McpToken }) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const revoke = useRevokeMcpToken();
    const { id, name } = token;
    const expired = new Date(token.expires_at) <= new Date();
    const revokeLabel = t('mcpTokens.revokeNamed', { name });

    async function handleRevoke() {
        const ok = await confirm({
            title: t('mcpTokens.revokeTitle'),
            description: t('mcpTokens.revokeBody', { name }),
            confirmLabel: t('mcpTokens.revoke'),
            variant: 'destructive'
        });
        if (ok) {
            revoke.mutate(id, {
                onSuccess: () => toast.success(t('mcpTokens.revoked'))
            });
        }
    }

    return (
        <li className="flex items-center gap-2 p-4">
            <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 text-sm font-medium break-words">
                        {name}
                    </p>
                    <Badge variant={token.can_write ? 'secondary' : 'outline'}>
                        {t(token.can_write
                            ? 'mcpTokens.readsAndChanges'
                            : 'mcpTokens.readsOnly')}
                    </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                    <span className={expired ? 'text-destructive' : undefined}>
                        {t(expired ? 'mcpTokens.expiredOn' : 'mcpTokens.expiresOn', {
                            date: formatDate(token.expires_at)
                        })}
                    </span>
                    {' · '}
                    {token.utc_last_used_on
                        ? t('mcpTokens.lastUsed', {
                            when: formatAgo(token.utc_last_used_on)
                        })
                        : t('mcpTokens.neverUsed')}
                </p>
            </div>
            <Button
                variant="ghost"
                size="icon"
                className="shrink-0 text-destructive"
                title={revokeLabel}
                aria-label={revokeLabel}
                disabled={revoke.isPending}
                onClick={() => void handleRevoke()}
            >
                <Trash2 />
            </Button>
        </li>
    );
}

function CreateForm({ onSecret, onClose }: {
    onSecret: (secret: string) => void;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const create = useCreateMcpToken(onSecret);
    const errors = fieldErrors(create.error);
    const writeId = useId();
    const [name, setName] = useState('');
    const [lifetime, setLifetime] = useState<Lifetime>('90');
    const [canWrite, setCanWrite] = useState(false);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        create.mutate({
            name, days: LIFETIMES[lifetime], can_write: canWrite
        });
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{t('mcpTokens.new')}</DialogTitle>
                <DialogDescription>{t('mcpTokens.newHint')}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
                <Field
                    label={t('common.name')}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    hint={t('mcpTokens.nameHint')}
                    error={errors.name}
                    maxLength={255}
                    autoComplete="off"
                    required
                    autoFocus
                />
                <SelectField
                    label={t('mcpTokens.lifetime')}
                    options={LIFETIME_OPTIONS.map(value => ({
                        value,
                        label: t('mcpTokens.days', { count: LIFETIMES[value] })
                    }))}
                    value={lifetime}
                    onChange={setLifetime}
                    error={errors.days}
                />
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                        <Label htmlFor={writeId}>{t('mcpTokens.canWrite')}</Label>
                        <p
                            id={`${writeId}-note`}
                            className="text-xs text-muted-foreground"
                        >
                            {t('mcpTokens.canWriteHint')}
                        </p>
                    </div>
                    <Switch
                        id={writeId}
                        aria-describedby={`${writeId}-note`}
                        checked={canWrite}
                        onCheckedChange={setCanWrite}
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={create.isPending}>
                        {t(create.isPending ? 'mcpTokens.creating' : 'mcpTokens.create')}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}

function NewSecret({ secret, onClose }: {
    secret: string;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(secret);
            setCopied(true);
        } catch (err) {
            console.error(err);
            toast.error(t('mcpTokens.copyFailed'));
        }
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{t('mcpTokens.createdTitle')}</DialogTitle>
                <DialogDescription className="rounded-md bg-amber-100 p-3 text-left text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                    {t('mcpTokens.shownOnce')}
                </DialogDescription>
            </DialogHeader>
            <Field
                label={t('mcpTokens.secret')}
                value={secret}
                onFocus={e => e.target.select()}
                className="font-mono"
                autoComplete="off"
                spellCheck={false}
                readOnly
            />
            <Field
                label={t('mcpTokens.address')}
                value={MCP_URL}
                onFocus={e => e.target.select()}
                hint={t('mcpTokens.addressHint')}
                className="font-mono"
                readOnly
            />
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                    {t('mcpTokens.done')}
                </Button>
                <Button type="button" onClick={() => void handleCopy()}>
                    {copied ? <Check /> : <Copy />}
                    <span aria-live="polite">
                        {t(copied ? 'mcpTokens.copied' : 'mcpTokens.copy')}
                    </span>
                </Button>
            </DialogFooter>
        </>
    );
}
