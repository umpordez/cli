import AuthModel from './models/auth.js';
import UserModel from './models/user.js';
import AccountModel from './models/account.js';
//: if mcpServer server
import McpTokenModel from './models/mcp-token.js';
//: end
//: if social
import OAuthModel from './models/oauth.js';
//: end
//: if iap
import PremiumModel from './models/premium.js';
//: end
import BaseModel from './models/base-model.js';
import { db } from './db.js';
import { AppError } from './errors.js';
import logger from './logger.js';
import {
    DEFAULT_LOCALE,
    translator,
    type Locale,
    type Translate
} from '#root/i18n/index.js';

class Context {
    locale: Locale;
    t: Translate;

    auth: AuthModel;
    user: UserModel;
    account: AccountModel;
    //: if mcpServer server
    mcpToken: McpTokenModel;
    //: end
    //: if social
    oauth: OAuthModel;
    //: end
    //: if iap
    premium: PremiumModel;
    //: end

    constructor(locale: Locale = DEFAULT_LOCALE) {
        this.locale = locale;
        this.t = translator(locale);
        this.auth = new AuthModel(this);
        this.user = new UserModel(this);
        this.account = new AccountModel(this);
        //: if mcpServer server
        this.mcpToken = new McpTokenModel(this);
        //: end
        //: if social
        this.oauth = new OAuthModel(this);
        //: end
        //: if iap
        this.premium = new PremiumModel(this);
        //: end
    }

    async knexTransaction(fn: () => Promise<void>): Promise<void> {
        const { knex } = db;

        try {
            await knex.transaction(async (trx) => {
                for (const key in this) {
                    const model: unknown = this[key];
                    if (model instanceof BaseModel) {
                        model.knex = trx;
                    }
                }

                await fn();
            });
        } finally {
            for (const key in this) {
                const model: unknown = this[key];
                if (model instanceof BaseModel) {
                    model.knex = knex;
                }
            }
        }
    }

    async pingDatabase(): Promise<void> {
        try {
            await db.knex.raw('SELECT 1');
        } catch (err) {
            logger.error('{db} ping failed', err);
            throw new AppError('databaseDown', 503);
        }
    }
}

export default Context;
