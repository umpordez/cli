import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SelectField } from '@/components/field';
import type { Role } from '@/lib/types';

/** Select with the translated name of each role. */
export function RoleField<R extends Role>({ roles, ...props }: {
    label: ReactNode;
    roles: readonly R[];
    value: R;
    onChange: (role: R) => void;
}) {
    const { t } = useTranslation();
    return (
        <SelectField
            {...props}
            options={roles.map(role => ({
                value: role, label: t(`roles.${role as Role}`)
            }))}
        />
    );
}
