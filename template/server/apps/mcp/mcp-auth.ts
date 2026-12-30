import type { AuthInfo } from '@modelcontextprotocol/server';
import type { User } from '#core/models/auth.js';
import type { McpCaller } from '#core/models/mcp-token.js';
import type { Locale } from '#root/i18n/index.js';

export class McpAuth implements AuthInfo {
    readonly token = '';
    readonly clientId: string;
    readonly scopes: string[];
    readonly user: User;
    readonly canWrite: boolean;

    constructor({ user, canWrite }: McpCaller, readonly locale: Locale) {
        this.user = user;
        this.canWrite = canWrite;
        this.clientId = user.id;
        this.scopes = canWrite ? ['read', 'write'] : ['read'];
    }
}
