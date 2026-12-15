# Architecture

How the code is organized and how to add to it. Style rules are in
[code.md](./code.md), endpoints in [doc/api.md](./doc/api.md).

## The idea

```
route  →  model  →  PostgreSQL
  │         │
  │         └─ the rules and the SQL, one class per entity
  └─ reads the request, calls a model, answers
```

- **Two APIs, one core.** `server/apps/api` serves signed-in clients and
  `server/apps/site-api` the public. Both use the models in
  `server/core`. For a third one, copy `site-api`.
- **A `Context` per request.** It holds the models and the language, so
  there is no shared state: `req.context.user.list()` in a route,
  `this.context.user.findById(id)` in a model.
- **Many accounts in one database.** Data belongs to an account, and
  every query filters by `account_id`.

```
users ── user_in_accounts (role) ── accounts ── your tables (account_id)
```

| Role | Where | Can |
|---|---|---|
| `admin` | `users.role` | Everything, in every account |
| `owner` | `user_in_accounts.role` | Everything in the account, delete it |
| `manager` | `user_in_accounts.role` | Settings and members, except owners |
| `user` | `user_in_accounts.role` | Use the account |

## Add a feature

Example: products that belong to an account.

### 1. Table

`cd server && npm run migrate:make create-products`, then:

```ts
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.raw(`
        CREATE TABLE products (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            account_id UUID NOT NULL
                REFERENCES accounts(id) ON DELETE CASCADE,
            name VARCHAR(255) NOT NULL,
            utc_created_on TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            utc_updated_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX idx_products_account ON products(account_id);
    `);
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.raw('DROP TABLE products');
}
```

Apply it with `npm run migrate:latest`.

### 2. Model

`server/core/models/product.ts`:

```ts
import BaseModel from './base.js';
import { NotFoundError } from '#core/errors.js';

class ProductModel extends BaseModel {
    async list(accountId: string) {
        return this.knex('products')
            .where({ account_id: accountId })
            .orderBy('name');
    }

    async create(accountId: string, data: { name: string }) {
        const [product] = await this.knex('products')
            .insert({ ...data, account_id: accountId })
            .returning('*');
        return product;
    }

    async delete(accountId: string, id: string) {
        const deleted = await this.knex('products')
            .where({ id, account_id: accountId })
            .delete();
        if (!deleted) {
            throw new NotFoundError('productNotFound');
        }
    }
}

export default ProductModel;
```

Register it in `server/core/context.ts`:

```ts
product: ProductModel;                        // with the other fields
this.product = new ProductModel(this);        // in the constructor
```

For search and pages, copy `list` from `core/models/account.ts`.

### 3. Texts

Add `productNotFound` to `errors` in every file of
`server/i18n/locales/`.

### 4. Route

`server/apps/api/routes/product.ts`:

```ts
import type { Express, Request, Response } from 'express';
import express from 'express';
import { z } from 'zod';
import trySetUserByTokenMiddleware
    from '#shared/middlewares/try-set-user-by-token.js';
import demandUserMiddleware from '#shared/middlewares/demand-user.js';
import demandAccountAccessMiddleware
    from '#shared/middlewares/demand-account-access.js';
import demandAccountRole from '#shared/middlewares/demand-account-role.js';
import { nameField } from '#shared/schemas.js';
import { buildHandler } from '#shared/utils.js';

const router = express.Router();
const demandManager = demandAccountRole('owner', 'manager');
const createSchema = z.object({ name: nameField });

async function handleList(req: Request, res: Response): Promise<void> {
    const products = await req.context.product.list(req.accountId!);
    res.json({ ok: true, products });
}

async function handleCreate(req: Request, res: Response): Promise<void> {
    const data = createSchema.parse(req.body);
    const product = await req.context.product.create(req.accountId!, data);
    res.json({ ok: true, product });
}

async function handleDelete(req: Request, res: Response): Promise<void> {
    await req.context.product.delete(
        req.accountId!,
        req.params.id as string
    );
    res.json({ ok: true });
}

router.get('/', buildHandler(handleList));
router.post('/', demandManager, buildHandler(handleCreate));
router.delete('/:id', demandManager, buildHandler(handleDelete));

export default function makeEndpoint(app: Express): void {
    app.use(
        '/api/account/:accountId/products',
        trySetUserByTokenMiddleware,
        demandUserMiddleware,
        demandAccountAccessMiddleware,
        router
    );
}
```

Call it in `routes/index.ts`, add the three endpoints to `doc/api.md`
and run `npm test`.

### 5. Screens

<!-- if admin -->
- Admin webapp: [ui/admin/AGENTS.md](./ui/admin/AGENTS.md#add-a-page).
<!-- end -->
<!-- if mobile -->
- Mobile app:
  [its AGENTS.md](./mobile/{{PROJECT_SLUG}}/AGENTS.md#add-a-screen).
<!-- end -->
<!-- if site -->
- Public page: an endpoint in `server/apps/site-api`, then
  [ui/site/AGENTS.md](./ui/site/AGENTS.md#add-a-page).
<!-- end -->

## Who can call a route

Pick the chain in `makeEndpoint`. Each step needs the ones above it.

| Middleware | Guarantees |
|---|---|
| `trySetUserByToken` | `req.user`, if there is a valid login |
| `demandUser` | Signed in, or 401 |
| `demandAdminUser` | Platform admin, or 403 |
| `demandAccountAccess` | Member of `:accountId`; sets `req.accountId` and `req.accountRole` |
| `demandAccountRole('owner', …)` | Has one of these roles in the account |

## More than one write

```ts
await req.context.knexTransaction(async () => {
    await req.context.account.update(accountId, data);
    await req.context.product.create(accountId, product);
    // if anything throws, nothing is saved
});
```

## Files

```ts
const upload = createS3Upload({
    folder: 'documents',
    allowedMimeTypes: ['application/pdf'],
    maxFileSize: 10 * 1024 * 1024
});

router.post('/', upload.single('file'), buildHandler(async (req, res) => {
    const file = req.file as Express.MulterS3.File;
    // save file.key; clients get generateSignedUrl(key)
    res.json({ ok: true, key: file.key });
}));
```

## Emails

1. Template in `server/emails/<name>.html`, with `t()` for the texts.
2. `emails.<name>` in every `i18n/locales/*.ts`, with a `subject`.
3. `await sendEmail(to, '<name>', vars, this.context.locale)`.

## Console tasks

One-off jobs with access to the models. Copy
`server/console/tasks/example.ts`, register it in `console/index.ts`
and run `npm run console -- --task=my-task`.
