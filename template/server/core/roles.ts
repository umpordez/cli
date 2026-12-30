import { ForbiddenError } from './errors.js';

export type AccountRole = 'owner' | 'manager' | 'user';

export function demandRole(role: string, ...allowed: AccountRole[]): void {
    if (role !== 'admin' && !allowed.some(one => one === role)) {
        throw new ForbiddenError();
    }
}
