import type { Role } from './role.js';

export type AccountStatus = 'active' | 'inactive' | 'suspended';

export interface Account {
    id: string;
    name: string;
    status: AccountStatus;
}

export interface ListedAccount extends Account {
    utc_created_on: string;
}

export interface UserAccount {
    account: Account;
    role: Role;
}

export interface Member {
    id: string;
    name: string;
    email: string;
    role: Role;
    utc_created_on: string;
}
