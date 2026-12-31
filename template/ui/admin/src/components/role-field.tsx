import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SelectField } from '@/components/field';
import type { Role } from '@shared/role';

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
