//: if mcpServer server
import type { User } from './auth.js';
//: end
import BaseModel from './base-model.js';
import type {
    AccountRow,
    CountRow,
    MembershipRow,
    UserRow
} from './rows.js';
import logger from '#core/logger.js';
import { hashPassword, PASSWORD_MIN } from '#core/passwords.js';
import {
    ValidationError,
    NotFoundError,
    ConflictError,
    ForbiddenError
} from '#core/errors.js';

export interface CreateUserData {
    email: string;
    password: string | null;
    name: string;
    role?: string | undefined;
    accountName?: string | undefined;
    skipAccountCreation?: boolean;
    provider?: 'google' | 'apple';
    providerUserId?: string;
    avatarUrl?: string | null;
    emailVerified?: boolean;
}

export interface UserAccount {
    account: {
        id: string;
        name: string;
        status: string;
    };
    role: string;
}

export interface UserWithAccounts {
    id: string;
    name: string;
    email: string;
    role: string;
    utc_created_on: string;
    accounts: { id: string; name: string; role: string }[];
}

export interface PaginatedResult<T> {
    rows: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface PageOptions {
    page?: number | undefined;
    limit?: number | undefined;
    search?: string | undefined;
}

export function pageOf(options: PageOptions) {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    return {
        page,
        limit,
        offset: (page - 1) * limit,
        search: options.search?.trim()
    };
}

export function totalOf(rows: CountRow[]): number {
    return parseInt(String(rows[0]?.count ?? 0), 10);
}

interface AccountLink {
    user_id: string;
    role: string;
    id: string;
    name: string;
}

const PROFILE = [
    'id',
    'name',
    'email',
    'role',
    'avatar_key',
    'is_premium',
    'premium_until',
    'premium_provider',
    'utc_email_verified_on',
    'utc_created_on'
] as const;

export const SUMMARY = [
    'id', 'email', 'name', 'role', 'utc_created_on'
] as const;

class UserModel extends BaseModel {
    private users() {
        return this.knex<UserRow>('users');
    }

    private async demandFreeEmail(
        email: string,
        exceptUserId: string = ''
    ): Promise<void> {
        const taken = await this.users()
            .where({ email })
            .first('id');

        if (taken && taken.id !== exceptUserId) {
            throw new ConflictError('emailInUse');
        }
    }

    async create(data: CreateUserData) {
        const email = data.email.toLowerCase().trim();
        await this.demandFreeEmail(email);

        const [user] = await this.users()
            .insert({
                email,
                password_hash: data.password
                    ? await hashPassword(data.password)
                    : null,
                name: data.name,
                role: data.role || 'user',
                provider: data.provider ?? null,
                provider_user_id: data.providerUserId ?? null,
                avatar_url: data.avatarUrl ?? null,
                utc_email_verified_on: data.emailVerified ? new Date() : null
            })
            .returning([...SUMMARY]);
        if (!user) {
            throw new Error(`insert of ${email} returned no row`);
        }

        if (data.skipAccountCreation) {
            logger.info(`{user} created user=${user.email} role=${user.role}`);
            return user;
        }

        const [account] = await this.knex<AccountRow>('accounts')
            .insert({
                name: data.accountName || data.name,
                status: 'active',
                settings: JSON.stringify({})
            })
            .returning('id');
        if (!account) {
            throw new Error(`insert of the account of ${email} failed`);
        }

        await this.knex<MembershipRow>('user_in_accounts').insert({
            user_id: user.id,
            account_id: account.id,
            role: 'owner'
        });

        logger.info(
            `{user} created user=${user.email}`
            + ` role=${user.role} account_id=${account.id}`
        );

        return user;
    }

    async findById(id: string) {
        const user = await this.users()
            .select(...PROFILE)
            .where({ id })
            .first();

        if (!user) {
            throw new NotFoundError('userNotFound');
        }

        return user;
    }

    //: if mcpServer server
    async findByEmail(email: string): Promise<User> {
        const user = await this.users()
            .select(...SUMMARY)
            .where({ email: email.toLowerCase().trim() })
            .first();

        if (!user) {
            throw new NotFoundError('userNotFound');
        }

        return user;
    }

    //: end
    async setPremium(
        userId: string,
        args: {
            active: boolean;
            until: Date | null;
            provider: 'apple' | 'google' | null;
            externalId: string | null;
        }
    ) {
        await this.findById(userId);
        await this.users()
            .where({ id: userId })
            .update({
                is_premium: args.active,
                premium_until: args.until,
                premium_provider: args.provider,
                premium_external_id: args.externalId
            });
        logger.info(
            `{user} premium-${args.active ? 'on' : 'off'} `
            + `user_id=${userId} provider=${args.provider ?? 'none'}`
        );
        return this.findById(userId);
    }

    async getPremiumStatus(userId: string): Promise<{
        is_premium: boolean;
        premium_until: Date | null;
    }> {
        const row = await this.users()
            .select('is_premium', 'premium_until')
            .where({ id: userId })
            .first();
        return {
            is_premium: !!row?.is_premium,
            premium_until: row?.premium_until ?? null
        };
    }

    async updateAvatar(userId: string, avatarKey: string | null) {
        await this.findById(userId);
        await this.users()
            .where({ id: userId })
            .update({ avatar_key: avatarKey });
        logger.info(`{user} avatar-updated user_id=${userId}`);
        return this.findById(userId);
    }

    async list(
        options: PageOptions = {}
    ): Promise<PaginatedResult<UserWithAccounts>> {
        const { page, limit, offset, search } = pageOf(options);

        const baseQuery = this.users().where(matching => {
            if (search) {
                matching.whereILike('name', `%${search}%`)
                    .orWhereILike('email', `%${search}%`);
            }
        });

        const total = totalOf(
            await baseQuery.clone().count<CountRow[]>('id as count')
        );

        const users = await baseQuery.clone()
            .select(...SUMMARY)
            .orderBy('utc_created_on', 'desc')
            .limit(limit)
            .offset(offset);

        const accountLinks = await this.knex('user_in_accounts as ua')
            .join('accounts as a', 'a.id', 'ua.account_id')
            .whereIn('ua.user_id', users.map(user => user.id))
            .select<AccountLink[]>('ua.user_id', 'ua.role', 'a.id', 'a.name');

        const rows = users.map(user => ({
            ...user,
            accounts: accountLinks
                .filter(link => link.user_id === user.id)
                .map(({ id, name, role }) => ({ id, name, role }))
        }));

        return {
            rows,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
    }

    async adminUpdate(
        id: string,
        data: {
            name?: string | undefined;
            email?: string | undefined;
            role?: string | undefined;
            password?: string | undefined;
        }
    ) {
        const current = await this.findById(id);

        const updateData: Partial<UserRow> = {};
        if (data.name) {
            updateData.name = data.name;
        }
        if (data.role) {
            updateData.role = data.role;
        }

        const email = data.email?.toLowerCase().trim();
        if (email && email !== current.email) {
            await this.demandFreeEmail(email, id);
            updateData.email = email;
            updateData.utc_email_verified_on = null;
        }

        if (data.password) {
            if (data.password.length < PASSWORD_MIN) {
                throw new ValidationError('passwordTooShort');
            }
            updateData.password_hash = await hashPassword(data.password);
        }

        if (Object.keys(updateData).length > 0) {
            await this.users().where({ id }).update(updateData);
        }

        if (data.password) {
            await this.context.auth.revokeSessions(id);
        }

        logger.info(`{user} admin-updated user_id=${id}`);

        return this.findById(id);
    }

    async delete(id: string, currentUserId: string): Promise<void> {
        if (id === currentUserId) {
            throw new ValidationError('userSelfDelete');
        }

        await this.findById(id);

        await this.knex('user_in_accounts').where({ user_id: id }).del();
        await this.knex('password_reset_tokens').where({ user_id: id }).del();
        await this.users().where({ id }).del();

        logger.info(`{user} deleted user_id=${id}`);
    }

    async updateProfile(
        userId: string,
        data: {
            name?: string | undefined;
            email?: string | undefined;
            currentPassword?: string | undefined;
        }
    ) {
        if (!data.name && !data.email) {
            throw new ValidationError('nameOrEmailRequired');
        }

        const current = await this.findById(userId);
        const updateData: Partial<UserRow> = {};
        if (data.name) {
            updateData.name = data.name;
        }

        const email = data.email?.toLowerCase().trim();
        const changesEmail = !!email && email !== current.email;
        if (email && changesEmail) {
            if (!data.currentPassword) {
                throw new ValidationError('passwordRequired');
            }
            await this.context.auth.demandPassword(
                userId,
                data.currentPassword
            );
            await this.demandFreeEmail(email, userId);
            updateData.email = email;
            updateData.utc_email_verified_on = null;
        }

        if (Object.keys(updateData).length === 0) {
            return current;
        }

        await this.users().where({ id: userId }).update(updateData);

        logger.info(`{user} profile-updated user_id=${userId}`);

        const updated = await this.findById(userId);
        if (changesEmail) {
            await this.context.auth.sendEmailLink(updated, 'verify');
        }
        return updated;
    }

    async getAccounts(userId: string): Promise<UserAccount[]> {
        const user = await this.users()
            .select('role')
            .where({ id: userId })
            .first();

        if (user?.role === 'admin') {
            const accounts = await this.knex<AccountRow>('accounts')
                .select('id', 'name', 'status')
                .orderBy('name');

            return accounts.map(account => ({ account, role: 'admin' }));
        }

        const rows = await this.knex('user_in_accounts as ua')
            .join('accounts as a', 'a.id', 'ua.account_id')
            .where('ua.user_id', userId)
            .select<(UserAccount['account'] & { role: string })[]>(
                'a.id', 'a.name', 'a.status', 'ua.role'
            );

        return rows.map(({ role, ...account }) => ({ account, role }));
    }

    async getAccount(
        userId: string,
        accountId: string,
        userRole: string
    ): Promise<UserAccount | null> {
        if (userRole === 'admin') {
            const account = await this.knex<AccountRow>('accounts')
                .select('id', 'name', 'status')
                .where({ id: accountId })
                .first();

            return account ? { account, role: 'admin' } : null;
        }

        const row = await this.knex('user_in_accounts as ua')
            .join('accounts as a', 'a.id', 'ua.account_id')
            .where({ 'ua.user_id': userId, 'ua.account_id': accountId })
            .first<UserAccount['account'] & { role: string }>(
                'a.id', 'a.name', 'a.status', 'ua.role'
            );

        if (!row) {
            return null;
        }

        const { role, ...account } = row;
        return { account, role };
    }

    async demandAccount(
        user: { id: string; role: string },
        accountId: string
    ): Promise<string> {
        if (user.role === 'admin') {
            return 'admin';
        }
        const found = await this.getAccount(user.id, accountId, user.role);
        if (!found) {
            throw new ForbiddenError('accountForbidden');
        }
        return found.role;
    }
}

export default UserModel;
