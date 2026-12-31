import { useTranslation } from 'react-i18next';
import type { AccountStatus } from '@shared/account';
import type { Role } from '@shared/role';
import { cn } from '@/lib/utils';

const GREEN = 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300';
const GRAY = 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
const RED = 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
const PURPLE = 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300';
const AMBER = 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300';
const BLUE = 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300';

const ROLE_COLORS: Record<Role, string> = {
    admin: PURPLE, owner: AMBER, manager: BLUE, user: GRAY
};

const STATUS_COLORS: Record<AccountStatus, string> = {
    active: GREEN, inactive: GRAY, suspended: RED
};

const DOT_COLORS: Record<AccountStatus, string> = {
    active: 'bg-green-500', inactive: 'bg-gray-400', suspended: 'bg-red-500'
};

const PILL = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium';

export function RoleBadge({ role }: { role: Role }) {
    const { t } = useTranslation();
    return (
        <span className={cn(PILL, ROLE_COLORS[role])}>
            {t(`roles.${role}`)}
        </span>
    );
}

export function StatusBadge({ status }: { status: AccountStatus }) {
    const { t } = useTranslation();
    return (
        <span className={cn(PILL, STATUS_COLORS[status])}>
            {t(`status.${status}`)}
        </span>
    );
}

export function StatusDot({ status }: { status: AccountStatus }) {
    const { t } = useTranslation();
    return (
        <span
            role="img"
            aria-label={t(`status.${status}`)}
            title={t(`status.${status}`)}
            className={cn('h-2 w-2 rounded-full shrink-0', DOT_COLORS[status])}
        />
    );
}
