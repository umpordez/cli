import type { ReactNode } from 'react';
import { CircleAlert, Inbox, RotateCw, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function PageHeader({ title, subtitle, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    /** Action buttons. */
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
                <h1 className="text-2xl font-bold leading-tight">{title}</h1>
                {subtitle && (
                    <p className="mt-1 max-w-[68ch] text-sm text-muted-foreground">{subtitle}</p>
                )}
            </div>
            {children}
        </div>
    );
}

/**
 * The sections of a page side by side on a big screen, and one after
 * the other on a small one: first all of `children`, then `side`.
 */
export function Columns({ side, children }: {
    side: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="grid items-start gap-4 xl:grid-cols-2">
            <div className="min-w-0 space-y-4">{children}</div>
            <div className="min-w-0 space-y-4">{side}</div>
        </div>
    );
}

/**
 * A part of a page, on a card. What goes inside is divided by lines or
 * space, never by another card.
 */
export function Section({ title, subtitle, action, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="rounded-lg border bg-card p-5">
            <div className="flex items-start gap-3 pb-4">
                <div className="flex-1">
                    <h2 className="text-lg font-semibold leading-tight">{title}</h2>
                    {subtitle && (
                        <p className="mt-1 max-w-[68ch] text-sm text-muted-foreground">{subtitle}</p>
                    )}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

/** A number that matters, with what it counts above. */
export function Stat({ label, value, note }: {
    label: ReactNode;
    value: ReactNode;
    note?: ReactNode;
}) {
    return (
        <div>
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
            {note && <div className="text-xs text-muted-foreground">{note}</div>}
        </div>
    );
}

const TONES = {
    good: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    warn: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    bad: 'bg-destructive/10 text-destructive',
    action: 'bg-primary/10 text-primary',
    quiet: 'bg-muted text-muted-foreground'
};

/** A short fact in color. The words say it too, never color alone. */
export function Tag({ tone = 'quiet', children }: {
    tone?: keyof typeof TONES;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap rounded-sm',
                'px-1.5 py-0.5 text-xs font-medium',
                TONES[tone]
            )}
        >
            {children}
        </span>
    );
}

/** Nothing to show yet: says so and, with `action`, offers what's next. */
export function EmptyState({ icon: Icon = Inbox, title, description, action, bare }: {
    icon?: LucideIcon;
    title: ReactNode;
    description?: ReactNode;
    /** A button or a link. */
    action?: ReactNode;
    /** No border: for inside a table or a Section. */
    bare?: boolean;
}) {
    return (
        <div
            className={cn(
                'flex flex-col items-center gap-2 px-4 py-10 text-center',
                !bare && 'rounded-lg border border-dashed'
            )}
        >
            <div className="mb-1 rounded-full bg-muted p-3 text-muted-foreground">
                <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-medium text-foreground">{title}</p>
            {description && (
                <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
            )}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}

/** A load that failed: why, and a button to try again. */
export function ErrorState({ title, error, onRetry, bare }: {
    /** In place of "Could not load this." */
    title?: ReactNode;
    /** What the query threw; its message is already translated. */
    error?: unknown;
    onRetry?: () => void;
    bare?: boolean;
}) {
    const { t } = useTranslation();
    return (
        <div
            role="alert"
            className={cn(
                'flex flex-col items-center gap-2 px-4 py-10 text-center',
                !bare && 'rounded-lg border'
            )}
        >
            <div className="mb-1 rounded-full bg-destructive/10 p-3 text-destructive">
                <CircleAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-medium text-foreground">
                {title ?? t('common.loadFailed')}
            </p>
            {error instanceof Error && (
                <p className="max-w-sm break-words text-sm text-muted-foreground">
                    {error.message}
                </p>
            )}
            {onRetry && (
                <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
                    <RotateCw />
                    {t('common.retry')}
                </Button>
            )}
        </div>
    );
}
