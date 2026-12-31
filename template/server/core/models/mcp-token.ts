import crypto from 'node:crypto';
import BaseModel from './base-model.js';
import type { User } from './auth.js';
import type { McpTokenRow, UserRow } from './rows.js';
import { SUMMARY } from './user.js';
import { NotFoundError } from '#core/errors.js';
import logger from '#core/logger.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const PREFIX = 'mcp_';
const TOKEN = /^mcp_[0-9a-f]{64}$/;

export const MCP_TOKEN_DAYS = [30, 90, 365] as const;

export type McpTokenDays = typeof MCP_TOKEN_DAYS[number];

export type McpToken = Omit<McpTokenRow, 'user_id' | 'token_hash'>;

export interface McpCaller {
    user: User;
    canWrite: boolean;
}

const SHOWN = [
    'id', 'name', 'can_write', 'expires_at',
    'utc_last_used_on', 'utc_created_on'
] as const;

function hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
}

class McpTokenModel extends BaseModel {
    private tokens() {
        return this.knex<McpTokenRow>('mcp_tokens');
    }

    async create(userId: string, data: {
        name: string;
        days: McpTokenDays;
        canWrite: boolean;
    }): Promise<{ token: string; mcpToken: McpToken }> {
        const token = PREFIX + crypto.randomBytes(32).toString('hex');
        const [mcpToken] = await this.tokens()
            .insert({
                user_id: userId,
                token_hash: hashToken(token),
                name: data.name,
                can_write: data.canWrite,
                expires_at: new Date(Date.now() + data.days * DAY)
            })
            .returning([...SHOWN]);
        if (!mcpToken) {
            throw new Error('the MCP token was not saved');
        }

        logger.info(
            `{mcp} token made id=${mcpToken.id} user_id=${userId}`
            + ` can_write=${data.canWrite}`
        );
        return { token, mcpToken };
    }

    async list(userId: string): Promise<McpToken[]> {
        return this.tokens()
            .select(...SHOWN)
            .where({ user_id: userId })
            .orderBy('utc_created_on', 'desc');
    }

    async revoke(userId: string, id: string): Promise<void> {
        const count = await this.tokens()
            .where({ id, user_id: userId })
            .del();
        if (!count) {
            throw new NotFoundError();
        }
        logger.info(`{mcp} token revoked id=${id} user_id=${userId}`);
    }

    async callerOf(token: string): Promise<McpCaller | null> {
        if (!TOKEN.test(token)) {
            return null;
        }
        const now = new Date();
        const found = await this.tokens()
            .select('id', 'user_id', 'can_write', 'utc_last_used_on')
            .where({ token_hash: hashToken(token) })
            .where('expires_at', '>', now)
            .whereNotExists(this.knex<UserRow>('users')
                .whereRaw('users.id = mcp_tokens.user_id')
                .whereRaw(
                    'users.utc_sessions_revoked_on >= '
                    + "date_trunc('second', mcp_tokens.utc_created_on)"
                ))
            .first();
        const user = found && await this.knex<UserRow>('users')
            .select(...SUMMARY)
            .where({ id: found.user_id })
            .first();
        if (!found || !user) {
            return null;
        }

        const lastUsed = found.utc_last_used_on?.getTime() ?? 0;
        if (now.getTime() - lastUsed > MINUTE) {
            await this.tokens()
                .where({ id: found.id })
                .update({ utc_last_used_on: now });
        }
        return { user, canWrite: found.can_write };
    }
}

export default McpTokenModel;
