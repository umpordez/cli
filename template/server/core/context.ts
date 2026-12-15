import AuthModel from './models/auth.js';
import UserModel from './models/user.js';
import AccountModel from './models/account.js';
import BaseModel from './models/base.js';
import Db from './db.js';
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

    // Add new models here as the project grows:
    // company: CompanyModel;
    // employee: EmployeeModel;
    // document: DocumentModel;

    constructor(locale: Locale = DEFAULT_LOCALE) {
        this.locale = locale;
        this.t = translator(locale);
        this.auth = new AuthModel(this);
        this.user = new UserModel(this);
        this.account = new AccountModel(this);
    }

    async knexTransaction(fn: () => Promise<void>): Promise<void> {
        const db = new Db();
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
}

export default Context;
