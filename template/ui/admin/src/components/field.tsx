import { useId, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Role } from '@/lib/types';

/** Label + input. */
export function Field({ label, ...props }: ComponentProps<'input'> & {
    label: ReactNode;
}) {
    const id = useId();
    return (
        <div className="space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <Input id={id} {...props} />
        </div>
    );
}

/** Label + select with the translated name of each role. */
export function RoleField<R extends Role>({ label, roles, value, onChange }: {
    label: ReactNode;
    roles: readonly R[];
    value: R;
    onChange: (role: R) => void;
}) {
    const { t } = useTranslation();
    const id = useId();
    return (
        <div className="space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <select
                id={id}
                value={value}
                onChange={e => onChange(e.target.value as R)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
                {roles.map(role => (
                    <option key={role} value={role}>
                        {t(`roles.${role as Role}`)}
                    </option>
                ))}
            </select>
        </div>
    );
}
