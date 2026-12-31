import { ForbiddenError } from './errors.js';
import type { AccountRole, Role } from '#shared/role.js';

export function demandRole(
    role: Role | undefined, ...allowed: AccountRole[]
): void {
    if (role !== 'admin' && !allowed.some(one => one === role)) {
        throw new ForbiddenError();
    }
}
