import type { ApiUser } from '../api';

export function isBackupFor(user: ApiUser): boolean {
    return !!user.is_premium;
}
