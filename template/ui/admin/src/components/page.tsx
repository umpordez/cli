import type { ReactNode } from 'react';
import { CircleAlert, Inbox, RotateCw, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, formatNumber } from '@/lib/utils';

export function PageHeader({ title, subtitle, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    /** Action buttons. */
    children?: ReactNode;
}) {
    return (
        // On a phone the buttons go under the title, not beside it.
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
                <h1 className="text-2xl font-bold break-words">{title}</h1>
                {subtitle && (
                    <p className="text-muted-foreground text-sm mt-1">{subtitle}</p>
                )}
            </div>
            {children && (
                <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
            )}
        </div>
    );
}

const ICON_COLORS = {
    gray: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
    blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
    green: 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400',
    purple: 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400',
    amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
};

export type IconColor = keyof typeof ICON_COLORS;

export function ColorIcon({ icon: Icon, color }: {
    icon: LucideIcon;
    color: IconColor;
}) {
    return (
        <div className={cn('p-2 rounded-md', ICON_COLORS[color])}>
            <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
    );
}

/** Bordered box with a title row. */
export function Section({ title, subtitle, icon, color = 'gray', action, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    icon?: LucideIcon;
    color?: IconColor;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="rounded-lg border">
            <div className="p-4 border-b flex items-center gap-3">
                {icon && <ColorIcon icon={icon} color={color} />}
                <div className="flex-1 min-w-0">
                    <h2 className="font-semibold">{title}</h2>
                    {subtitle && (
                        <p className="text-xs text-muted-foreground">{subtitle}</p>
                    )}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

export function StatCard({ label, icon, color, children }: {
    label: ReactNode;
    icon: LucideIcon;
    color: IconColor;
    children: ReactNode;
}) {
    return (
        <div className="rounded-lg border p-4">
            <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">{label}</p>
                <ColorIcon icon={icon} color={color} />
            </div>
            <div className="mt-2">{children}</div>
        </div>
    );
}

/** The big number of a StatCard, or its placeholder while it loads. */
export function StatNumber({ value }: { value: number | undefined }) {
    if (value === undefined) {
        return <Skeleton className="h-9 w-16" />;
    }
    return <p className="text-3xl font-bold tabular-nums">{formatNumber(value)}</p>;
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
