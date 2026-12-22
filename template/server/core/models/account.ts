import BaseModel from './base.js';
import type {
    AccountRow,
    CountRow,
    MembershipRow,
    UserRow
} from './rows.js';
import {
    pageOf,
    totalOf,
    type PageOptions,
    type PaginatedResult
} from './user.js';
import logger from '#core/logger.js';
import { NotFoundError, ForbiddenError, ConflictError } from '#core/errors.js';

interface Member {
    id: string;
    name: string;
    email: string;
    role: string;
    utc_created_on: string;
}

function demandOwnerFor(actorRole: string, ...roles: string[]): void {
    if (roles.includes('owner') && !['owner', 'admin'].includes(actorRole)) {
        throw new ForbiddenError('memberOwnerOnly');
    }
}

function settingsOf(account: AccountRow): Record<string, unknown> {
    if (typeof account.settings !== 'string') {
        return account.settings ?? {};
    }
    const parsed: unknown = JSON.parse(account.settings || '{}');
    return parsed && typeof parsed === 'object'
        ? { ...parsed }
        : {};
}

class AccountModel extends BaseModel {
    private accounts() {
        return this.knex<AccountRow>('accounts');
    }

    private memberships() {
        return this.knex<MembershipRow>('user_in_accounts');
    }

    async list(options: PageOptions = {}): Promise<PaginatedResult<{
        id: string;
        name: string;
        status: string;
        utc_created_on: string;
    }>> {
        const { page, limit, offset, search } = pageOf(options);

        const baseQuery = this.accounts().where(matching => {
            if (search) {
                matching.whereILike('name', `%${search}%`);
            }
        });

        const total = totalOf(
            await baseQuery.clone().count<CountRow[]>('id as count')
        );

        const rows = await baseQuery.clone()
            .select('id', 'name', 'status', 'utc_created_on')
            .orderBy('utc_created_on', 'desc')
            .limit(limit)
            .offset(offset);

        return {
            rows,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
    }

    async listPublic() {
        return this.accounts()
            .select('id', 'name')
            .where({ status: 'active' })
            .limit(10);
    }

    async findById(id: string) {
        const account = await this.accounts().where({ id }).first();

        if (!account) {
            throw new NotFoundError('accountNotFound');
        }

        return {
            id: account.id,
            name: account.name,
            status: account.status,
            settings: settingsOf(account)
        };
    }

    async update(
        id: string,
        data: {
            name?: string | undefined;
            settings?: Record<string, unknown> | undefined;
        }
    ) {
        await this.findById(id);

        const updateData: Partial<AccountRow> = {};
        if (data.name) {
            updateData.name = data.name;
        }
        if (data.settings) {
            updateData.settings = JSON.stringify(data.settings);
        }

        if (Object.keys(updateData).length > 0) {
            await this.accounts().where({ id }).update(updateData);
        }

        logger.info(`{account} updated account_id=${id}`);

        return this.findById(id);
    }

    async delete(id: string, userId: string, userRole: string) {
        if (userRole !== 'owner' && userRole !== 'admin') {
            throw new ForbiddenError('accountDeleteOwnerOnly');
        }

        await this.findById(id);

        await this.memberships().where({ account_id: id }).delete();
        await this.accounts().where({ id }).delete();

        logger.info(`{account} deleted account_id=${id} by user_id=${userId}`);
    }

    async listMembers(
        accountId: string,
        options: PageOptions = {}
    ): Promise<PaginatedResult<Member>> {
        await this.findById(accountId);

        const { page, limit, offset, search } = pageOf(options);

        const baseQuery = this.knex('user_in_accounts as ua')
            .join('users as u', 'u.id', 'ua.user_id')
            .where('ua.account_id', accountId)
            .where(matching => {
                if (search) {
                    matching.whereILike('u.name', `%${search}%`)
                        .orWhereILike('u.email', `%${search}%`);
                }
            });

        const total = totalOf(
            await baseQuery.clone().count<CountRow[]>('ua.user_id as count')
        );

        const rows = await baseQuery.clone()
            .select<Member[]>(
                'u.id',
                'u.name',
                'u.email',
                'ua.role',
                'ua.utc_created_on'
            )
            .orderBy('ua.utc_created_on', 'asc')
            .limit(limit)
            .offset(offset);

        return {
            rows,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
    }

    async addMember(
        accountId: string,
        data: { email: string; role: string; name?: string | undefined },
        actor: { name: string; role: string }
    ) {
        demandOwnerFor(actor.role, data.role);
        const account = await this.findById(accountId);

        const email = data.email.toLowerCase().trim();
        const existing = await this.knex<UserRow>('users')
            .select('id', 'name', 'email')
            .where({ email })
            .first();

        const user = existing ?? await this.context.user.create({
            email,
            password: null,
            name: data.name || email,
            role: 'user',
            skipAccountCreation: true
        });

        const membership = await this.memberships()
            .where({ user_id: user.id, account_id: accountId })
            .first();

        if (membership) {
            throw new ConflictError('memberExists');
        }

        await this.memberships().insert({
            user_id: user.id,
            account_id: accountId,
            role: data.role
        });

        if (!existing) {
            await this.context.auth.sendEmailLink(user, 'invite', {
                inviter: actor.name,
                account: account.name
            });
        }

        logger.info(
            `{account} added member user_id=${user.id}`
            + ` to account_id=${accountId} role=${data.role}`
        );

        return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: data.role,
            invited: !existing
        };
    }

    async updateMemberRole(
        accountId: string,
        userId: string,
        role: string,
        actorRole: string
    ) {
        const member = await this.memberships()
            .where({ user_id: userId, account_id: accountId })
            .first();

        if (!member) {
            throw new NotFoundError('memberNotFound');
        }
        demandOwnerFor(actorRole, role, member.role);

        if (member.role === 'owner' && role !== 'owner') {
            const owners = totalOf(await this.memberships()
                .where({ account_id: accountId, role: 'owner' })
                .count<CountRow[]>('id as count'));
            if (owners < 2) {
                throw new ForbiddenError('memberLastOwner');
            }
        }

        await this.memberships()
            .where({ user_id: userId, account_id: accountId })
            .update({ role });

        logger.info(
            `{account} updated member role user_id=${userId}`
            + ` account_id=${accountId} role=${role}`
        );
    }

    async removeMember(accountId: string, userId: string) {
        const member = await this.memberships()
            .where({ user_id: userId, account_id: accountId })
            .first();

        if (!member) {
            throw new NotFoundError('memberNotFound');
        }

        if (member.role === 'owner') {
            throw new ForbiddenError('memberIsOwner');
        }

        await this.memberships()
            .where({ user_id: userId, account_id: accountId })
            .delete();

        logger.info(
            `{account} removed member user_id=${userId}`
            + ` from account_id=${accountId}`
        );
    }

    async getAccountDashboard(accountId: string) {
        const members = totalOf(await this.memberships()
            .where({ account_id: accountId })
            .count<CountRow[]>('user_id as count'));

        const membersByDay = await this.knex.raw<{
            rows: { date: Date; count: number }[];
        }>(`
            SELECT
                d::date as date,
                COUNT(ua.user_id)::int as count
            FROM generate_series(
                CURRENT_DATE - INTERVAL '13 days',
                CURRENT_DATE,
                '1 day'
            ) d
            LEFT JOIN user_in_accounts ua
                ON ua.utc_created_on::date = d::date
                AND ua.account_id = ?
            GROUP BY d::date
            ORDER BY d::date ASC
        `, [accountId]);

        return {
            stats: { members },
            membersByDay: membersByDay.rows
        };
    }

    async getDashboardStats() {
        const users = totalOf(
            await this.knex('users').count<CountRow[]>('id as count')
        );
        const accounts = totalOf(
            await this.accounts().count<CountRow[]>('id as count')
        );

        const recentUsers = await this.knex<UserRow>('users')
            .select('id', 'name', 'email', 'role', 'utc_created_on')
            .orderBy('utc_created_on', 'desc')
            .limit(5);

        const recentAccounts = await this.accounts()
            .select('id', 'name', 'status', 'utc_created_on')
            .orderBy('utc_created_on', 'desc')
            .limit(5);

        const usersByDay = await this.knex.raw<{
            rows: { date: Date; count: number }[];
        }>(`
            SELECT
                d::date as date,
                COUNT(u.id)::int as count
            FROM generate_series(
                CURRENT_DATE - INTERVAL '13 days',
                CURRENT_DATE,
                '1 day'
            ) d
            LEFT JOIN users u ON u.utc_created_on::date = d::date
            GROUP BY d::date
            ORDER BY d::date ASC
        `);

        return {
            stats: { users, accounts },
            recentUsers,
            recentAccounts,
            usersByDay: usersByDay.rows
        };
    }
}

export default AccountModel;
