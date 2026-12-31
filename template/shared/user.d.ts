import type { Role } from './role.js';

export interface User {
    id: string;
    name: string;
    email: string;
    role: Role;
    utc_created_on: string;
}

export interface UserWithAccounts extends User {
    accounts: { id: string; name: string; role: Role }[];
}
