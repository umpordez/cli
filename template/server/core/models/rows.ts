import type { AccountStatus } from '#shared/account.js';
import type { Role } from '#shared/role.js';

export interface UserRow {
    id: string;
    email: string;
    password_hash: string | null;
    name: string;
    role: Role;
    avatar_key: string | null;
    avatar_url: string | null;
    provider: string | null;
    provider_user_id: string | null;
    is_premium: boolean;
    premium_until: Date | null;
    premium_provider: string | null;
    premium_external_id: string | null;
    utc_email_verified_on: Date | null;
    utc_sessions_revoked_on: Date | null;
    utc_created_on: string;
}

export interface AccountRow {
    id: string;
    name: string;
    status: AccountStatus;
    settings: Record<string, unknown> | string | null;
    utc_created_on: string;
}

export interface MembershipRow {
    id: string;
    user_id: string;
    account_id: string;
    role: Role;
    utc_created_on: string;
}

export type EmailTokenPurpose = 'reset' | 'invite' | 'verify';

export interface EmailTokenRow {
    id: string;
    user_id: string;
    token_hash: string;
    purpose: EmailTokenPurpose;
    expires_at: Date;
    used: boolean;
}

export interface RefreshTokenRow {
    id: string;
    user_id: string;
    token_hash: string;
    expires_at: Date;
    user_agent: string | null;
}

export type OneTimeCodePurpose = 'google-app' | 'apple-nonce';

export interface OneTimeCodeRow {
    id: string;
    code_hash: string;
    purpose: OneTimeCodePurpose;
    user_id: string | null;
    challenge: string | null;
    expires_at: Date;
}

//: if mcpServer server
export interface McpTokenRow {
    id: string;
    user_id: string;
    token_hash: string;
    name: string;
    can_write: boolean;
    expires_at: Date;
    utc_last_used_on: Date | null;
    utc_created_on: Date;
}

//: end
export interface CountRow {
    count: string | number;
}
