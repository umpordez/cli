import type { Knex } from 'knex';
import { normalizeEmail } from './auth.js';
import BaseModel from './base-model.js';
import {
    pageOf, paginate, totalOf, type PageOptions, type PaginatedResult
} from './pages.js';
import type {
    AccountRow,
    CountRow,
    MembershipRow,
    UserRow
} from './rows.js';
import logger from '#core/logger.js';
import { NotFoundError, ForbiddenError, ConflictError } from '#core/errors.js';

interface DayCount {
    date: Date;
    count: number;
}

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

    private membership(accountId: string, userId: string) {
        return this.memberships()
            .where({ user_id: userId, account_id: accountId });
    }

    private async findMembership(
        accountId: string,
        userId: string
    ): Promise<MembershipRow> {
        const member = await this.membership(accountId, userId).first();
        if (!member) {
            throw new NotFoundError('memberNotFound');
        }
        return member;
    }

    async list(options: PageOptions = {}): Promise<PaginatedResult<{
        id: string;
        name: string;
        status: string;
        utc_created_on: string;
    }>> {
        const asked = pageOf(options);
        const { search } = asked;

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
            .limit(asked.limit)
            .offset(asked.offset);

        return paginate(rows, total, asked);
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

        const asked = pageOf(options);
        const { search } = asked;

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
            .limit(asked.limit)
            .offset(asked.offset);

        return paginate(rows, total, asked);
    }

    async addMember(
        accountId: string,
        data: { email: string; role: string; name?: string | undefined },
        actor: { name: string; role: string }
    ) {
        demandOwnerFor(actor.role, data.role);
        const account = await this.findById(accountId);

        const email = normalizeEmail(data.email);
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

        if (await this.membership(accountId, user.id).first()) {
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

    private async countOwners(accountId: string): Promise<number> {
        return totalOf(await this.memberships()
            .where({ account_id: accountId, role: 'owner' })
            .count<CountRow[]>('id as count'));
    }

    async updateMemberRole(
        accountId: string,
        userId: string,
        role: string,
        actorRole: string
    ) {
        const member = await this.findMembership(accountId, userId);
        demandOwnerFor(actorRole, role, member.role);

        const leavesOwner = member.role === 'owner' && role !== 'owner';
        if (leavesOwner && await this.countOwners(accountId) < 2) {
            throw new ForbiddenError('memberLastOwner');
        }

        await this.membership(accountId, userId).update({ role });

        logger.info(
            `{account} updated member role user_id=${userId}`
            + ` account_id=${accountId} role=${role}`
        );
    }

    async removeMember(accountId: string, userId: string) {
        const member = await this.findMembership(accountId, userId);

        if (member.role === 'owner') {
            throw new ForbiddenError('memberIsOwner');
        }

        await this.membership(accountId, userId).delete();

        logger.info(
            `{account} removed member user_id=${userId}`
            + ` from account_id=${accountId}`
        );
    }

    private async countByDay(created: Knex.QueryBuilder): Promise<DayCount[]> {
        const { rows } = await this.knex.raw<{ rows: DayCount[] }>(`
            SELECT
                d::date as date,
                COUNT(created.utc_created_on)::int as count
            FROM generate_series(
                CURRENT_DATE - INTERVAL '13 days',
                CURRENT_DATE,
                '1 day'
            ) d
            LEFT JOIN ? created ON created.utc_created_on::date = d::date
            GROUP BY d::date
            ORDER BY d::date ASC
        `, [created.select('utc_created_on')]);
        return rows;
    }

    async getAccountDashboard(accountId: string) {
        const members = totalOf(await this.memberships()
            .where({ account_id: accountId })
            .count<CountRow[]>('user_id as count'));

        const membersByDay = await this.countByDay(
            this.memberships().where({ account_id: accountId })
        );

        return { stats: { members }, membersByDay };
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

        const usersByDay = await this.countByDay(this.knex('users'));

        return {
            stats: { users, accounts },
            recentUsers,
            recentAccounts,
            usersByDay
        };
    }
}

export default AccountModel;
