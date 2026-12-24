# {{PROJECT_NAME}}

<!-- if templateSource -->

> This is the README every project made by `umpordez` starts with. The
> names in double braces are filled in when the project is created, and
> each project keeps only the parts about the pieces it has.

<!-- end -->

{{PROJECT_DESCRIPTION}}

How to run it, how it is built and how it ships. What comes next is
in [ROADMAP.md](./ROADMAP.md), what shipped in
[CHANGELOG.md](./CHANGELOG.md),
the store listings in [STORE.md](./STORE.md), <!-- if storeKit -->
and the rules for writing code here in [AGENTS.md](./AGENTS.md).

## Run it

<!-- if server -->

Needs Node (see `.nvmrc`) and PostgreSQL running locally.

```bash
./install.sh    # dependencies + .env files: check DB_* in server/.env
./seed.sh       # create the database and the first admin user
./dev.sh        # start everything, Ctrl+C stops
```

| What | Where |
|---|---|
| Admin webapp | http://localhost:{{ADMIN_UI_PORT}} <!-- if admin --> |
| Site | http://localhost:{{SITE_PORT}} <!-- if site --> |
| API | http://localhost:{{API_PORT}}/api |
| Public API | http://localhost:{{SITE_API_PORT}}/site |
| MCP server | http://127.0.0.1:{{MCP_PORT}}/mcp <!-- if mcpServer --> |

First login: `{{ADMIN_EMAIL}}`, with the password `./seed.sh` printed
once (`ADMIN_PASSWORD=… ./seed.sh` chooses it). `./install.sh` wrote a
`JWT_TOKEN_SECRET` of its own in `server/.env`.

<!-- end -->
<!-- if !server -->

Needs Node (see `.nvmrc`).

```bash
./install.sh
./dev.sh
```

The site runs on http://localhost:{{SITE_PORT}}. <!-- if site -->
The MCP server runs on http://127.0.0.1:{{MCP_PORT}}/mcp. <!-- if mcpServer -->

<!-- end -->
<!-- if mobile -->

The first time, build the app into a simulator or device (needs Xcode
or Android Studio). Later, `./dev.sh` is enough:

```bash
cd mobile/{{PROJECT_SLUG}}
npm run ios        # or: npm run android
```

It is a development build, not Expo Go: run it again only after adding
a native package. On a connected iPhone: `./scripts/run-ios.sh`.

<!-- end -->

## What was created

Each app is an npm package of its own. They talk over HTTP and never
import each other.

| Folder | What it is |
|---|---|
| `server/` | Express + PostgreSQL: two APIs over one `core/`. Login, accounts with roles, uploads, emails <!-- if server --> |
| `server/apps/mcp/` | MCP server: what AI apps can do here, as the person who connected them: [MCP server](#mcp-server) <!-- if mcpServer server --> |
| `ui/admin/` | React webapp: dashboard, users, accounts, members, profile <!-- if admin --> |
| `ui/site/` | Public site, rendered on the server, SEO ready <!-- if site --> |
| `server/` | MCP server, `apps/mcp/` over `core/`: tools, a resource and a prompt for AI apps, over stdio and HTTP: [MCP server](#mcp-server) <!-- if mcpServer !server --> |
| `mobile/{{PROJECT_SLUG}}/` | Expo app: onboarding, login, offline SQLite, backup, notifications <!-- if fullApp --> |
| `mobile/{{PROJECT_SLUG}}/` | Expo app that works offline, data in SQLite on the device, no login <!-- if localApp --> |
| `scripts/` | Run on a device, icons, version bump, the database: [Scripts](#scripts) <!-- if mobile --> |
| `scripts/` | `setup.sh` and `deploy.sh`, for the production server <!-- if deploy !mobile --> |
| `misc/` | nginx, systemd and log rotation: [Production](#production) <!-- if deploy --> |

<!-- if !mcpOnly -->

Languages: {{LOCALE_LIST}}, in every app. Each one keeps its texts in
`i18n/locales/<code>.ts`; the default language defines the keys, and
`tsc` fails when another one is missing a key.

<!-- end -->
<!-- if server -->

## Server

A route reads the request, calls a model and answers; the model has
the rules and the SQL.

```
server/
├── apps/api/routes/       main API, port {{API_PORT}}, one file per resource
├── apps/site-api/routes/  public API, port {{SITE_API_PORT}}, no login
├── apps/shared/           middlewares, buildHandler, zod fields, http.ts
├── core/context.ts        every model, created fresh on each request
├── core/models/           one class per entity: the only place with SQL
├── core/                  errors, email, s3, oauth, content, logger,
│                          redact, env.ts and config.ts (checks .env)
├── i18n/locales/          errors, messages and emails in each language
├── emails/                HTML templates (texts come from i18n)
├── migrations/            raw SQL
├── console/tasks/         command line tasks
└── tests/                 node:test
```

- A third API is a copy of `apps/site-api`.
- The MCP server is one more app over the same `core/`: <!-- if mcpServer server -->
  `apps/mcp/`, in [MCP server](#mcp-server). <!-- if mcpServer server -->
- A `Context` per request holds the models and the language:
  `req.context.user.list()` in a route, `this.context.user` in a model.
- Many accounts in one database. A user belongs to accounts with a
  role in each, and every query on account data filters by
  `account_id`:

```
users ── user_in_accounts (role) ── accounts ── your tables (account_id)
```

| Role | Where | Can |
|---|---|---|
| `admin` | `users.role` | Everything, in every account |
| `owner` | `user_in_accounts.role` | Everything in the account, delete it |
| `manager` | `user_in_accounts.role` | Settings and members, except owners |
| `user` | `user_in_accounts.role` | Use the account |

A request goes: log, security headers and CORS, context, origin, body,
rate limit (public routes), the middlewares below, handler, model.
Anything thrown reaches the error handler, which logs, translates and
answers.

| Middleware | Guarantees |
|---|---|
| `trySetUserByToken` | `req.user`, if there is a valid login |
| `demandUser` | Signed in, or 401 |
| `demandAdminUser` | Platform admin, or 403 |
| `demandAccountAccess` | Member of `:accountId`; sets `req.accountId` and `req.accountRole` |
| `demandAccountRole('owner', …)` | Has one of these roles in the account |

**Login** is a JWT that lasts an hour and a refresh token that lasts
60 days and works once: each use returns a new pair. A browser (a
request with `Origin`) gets both as httpOnly cookies (`auth_token`,
`refresh_token`), never in JSON; an app gets them in the answer and
sends `Authorization: Bearer <token>`. Refresh, reset, invite and
verify tokens are saved as a sha256 hash, and a new password signs the
user out everywhere (`auth.revokeSessions`).

**An email is proved by a link.** Signup sends one
(`users.utc_email_verified_on`), an invited member gets one to choose
a password, and a new email in the profile needs the current password
and a new proof. A social login that finds an unproved user with the
same email takes it over: that password and its sessions are gone.

```bash
cd server
npm run dev                  # main API; npm run dev:site-api for the public one
npm run migrate:make NAME    # then migrate:latest, migrate:rollback
npm run console              # lists the tasks; -- --task=<name> runs one
npx tsc --noEmit && npm run lint && npm test
```

### Add a feature

Products that belong to an account, as an example:

1. Table. `npm run migrate:make create-products`: raw SQL in
   `knex.schema.raw`, with `id`, `account_id` (foreign key and index),
   `utc_created_on`, `utc_updated_on`. Then `npm run migrate:latest`.
2. Model. `core/models/product.ts`, a class that extends
   `BaseModel`; copy `core/models/account.ts`, which has search and
   pages. Register it in `core/context.ts`.
3. Texts. Its error keys (`productNotFound`) under `errors` in
   every file of `i18n/locales/`.
4. Route. `apps/api/routes/product.ts`; copy `routes/account.ts`.
   A handler parses the body with zod, calls the model and answers
   `{ ok: true, … }`, wrapped in `buildHandler()`. `makeEndpoint` picks
   the middlewares. Call it in `routes/index.ts`, add its rows to the
   [API](#api) table and run `npm test`, which compares the two.

What is already there to use:

- A public route that writes gets a limit from
  `apps/shared/middlewares/rate-limit.ts`, by IP and by email. The
  counters are in memory, one set per process; `TRUST_PROXY` in `.env`
  says how many proxies are in front, and `LISTEN_HOST` the address
  the APIs listen on: in production only `127.0.0.1`, behind nginx.
- More than one write: `req.context.knexTransaction(async () => …)`.
  If anything throws, nothing is saved.
- Files: `createS3Upload({ folder, extensions, maxFileSize })`
  as a middleware: `folder(req)` says whose file it is, and
  `extensions` maps each allowed type to its extension, so neither
  comes from the name the client sent. Save `file.key`; clients get
  `generateSignedUrl(key)`.
- Emails: a template in `emails/<name>.html`, `emails.<name>` with
  a `subject` in every language, then `sendEmail(to, '<name>', vars,
  locale)`.
- Console tasks: copy `console/tasks/example.ts` and register it in
  `console/index.ts`.
- Configuration: `.env` is read and checked once, at boot, by
  `core/config.ts`. In production a missing or sample
  `JWT_TOKEN_SECRET` (`.env.sample` has `change-me`), or a `DOMAIN`
  that is not a list of origins, stops the server with the reason. Add
  what your code needs to its schema and to `.env.sample`.
- Logs go through `core/redact.ts`: tokens in URLs and the values
  of keys like `password` come out as `[redacted]`.
- Tests over HTTP: `createApp()` (`apps/api/create-app.ts`) builds
  the app without listening, for supertest. They use the database of
  `.env`; `tests/helpers.ts` creates users and deletes them at the end.
  `createApp({ createContext })` swaps the Context, to make a model
  fail on purpose.

### API

Main API on port {{API_PORT}}, public API on {{SITE_API_PORT}},
the MCP server (`POST /mcp`, `GET /health`) on {{MCP_PORT}}, <!-- if mcpServer server -->
one file per section in `server/apps/*/routes/`. `npm test` in `server/`
fails when the table below misses an endpoint or keeps an old one.

- Access: `public` needs no login, `user` is signed in, `member`
  belongs to `:accountId`, `manager` and `owner` are roles in it, and
  `admin` passes as owner anywhere.
- `MCP token` is a personal token, made for an AI app. It opens <!-- if mcpServer server -->
  `POST /mcp` and nothing of the APIs, and a login does not open <!-- if mcpServer server -->
  `/mcp`: [MCP server](#mcp-server). <!-- if mcpServer server -->
- Language: send `Accept-Language`; messages and emails come in it.
- Success is `{ "ok": true, … }`. Errors carry a status, a
  stable `code` to use in code and a translated `message`: `{ "ok":
  false, "code": "emailInUse", "message": "…" }`. All the codes are
  `errors` in `server/i18n/locales/`. From a form, 400 comes with
  `fieldInvalid` and `errors: { field, message }[]`; 429 has a
  `Retry-After` header; 503 is the database not answering.
- Lists take `?page=1&limit=20&search=` (`limit` up to 100) and
  answer `rows`, `total`, `page`, `limit` and `totalPages`.
- Bodies are JSON up to 100 kB (`health/sync` takes 1 MB, after
  the login). A query, a parameter or a body that does not parse is a
  400: ids are UUIDs, a repeated `?search=` is refused.
- Origin: a request that is not a `GET` and carries an `Origin`
  outside `DOMAIN` (`SITE_DOMAIN` on the public API) is a 403
  `originNotAllowed`. Apps send no `Origin`.

| Endpoint | Access | Send | Get |
|---|---|---|---|
| `GET /api/status` | public | | 200 when the API and its database answer, 503 otherwise |
| `POST /api/login` | public | `email`, `password` | `user`, and the session: `token` and `refreshToken` for an app, two httpOnly cookies for a browser |
| `POST /api/signup` | public | `email`, `password` (8 to 72), `name`, `account_name?` | `user`, `account`, the session. Sends the link that verifies the email. An email in use is a 409 `emailInUse` |
| `POST /api/logout` | public | `refreshToken?` (an app; a browser sends its cookie) | clears the cookies, revokes the refresh token |
| `POST /api/auth/refresh` | public | `refreshToken` (an app; a browser sends its cookie) | `user`, a new session. A refresh token works once |
| `POST /api/forgot-password` | public | `email` | `message`; the same when the email does not exist |
| `GET /api/reset-password/:token` | public | | `ok: false` when expired or used |
| `POST /api/reset-password/:token` | public | `password` (8 to 72) | `message`. Also how an invited member chooses a password |
| `POST /api/verify-email/:token` | public | | `message`; 404 when expired or used |
| `POST /api/auth/apple/nonce` | public | | `nonce` to give Apple: 10 minutes, one use |
| `POST /api/auth/apple/mobile` | public | `id_token` (with that nonce), `firstName?`, `lastName?` | `user`, tokens |
| `GET /api/auth/google/app` | public | `?challenge=`: base64url SHA-256 of a verifier the app keeps | redirect to Google, with a signed state |
| `GET /api/auth/google/callback` | public | called by Google | redirect to `{{MOBILE_SCHEME}}://auth?code=…` (60 seconds, one use), or `?error=…`. No token goes in a URL |
| `POST /api/auth/google/exchange` | public | `code`, `verifier` | `user`, tokens |
| `GET /api/auth` | user | `?account=<id>` (optional) | `user`; with `account`, also `account` and the `role` in it |
| `GET /api/user/accounts` | user | | `accounts: { account, role }[]` |
| `POST /api/user/update-profile` | user | `name`, `email`, `current_password` (only for a new email) | `user`. A new email is unverified and gets a new link |
| `POST /api/user/change-password` | user | `current_password`, `new_password` (8 to 72), `refreshToken?` | `message`, a new `token` (or cookie). Every other session ends |
| `POST /api/user/avatar` | user | form field `avatar`: JPG, PNG or WebP up to 2 MB | `user` |
| `DELETE /api/user/avatar` | user | | `user` |
| `GET /api/user/mcp-tokens` | user | | `tokens: { id, name, can_write, expires_at, utc_last_used_on, utc_created_on }[]` <!-- if mcpServer server --> |
| `POST /api/user/mcp-tokens` | user | `name`, `days` (30, 90 or 365), `can_write?` | `token`, only this once, and `mcpToken`, its row in the list <!-- if mcpServer server --> |
| `DELETE /api/user/mcp-tokens/:id` | user | | only a token of yours, and it stops working at once <!-- if mcpServer server --> |
| `GET /api/account/:accountId/dashboard` | member | | `stats: { members }`, `membersByDay` (14 days) |
| `GET /api/account/:accountId/settings` | member | | `account` |
| `POST /api/account/:accountId/settings` | manager | `name`, `settings?` (object) | `account` |
| `DELETE /api/account/:accountId/delete` | owner | | |
| `GET /api/account/:accountId/members` | member | list parameters | list of `{ id, name, email, role, utc_created_on }` |
| `POST /api/account/:accountId/members` | manager | `email`, `role?`, `name?` | `member`. An email without a user gets one with no password and an invite link to choose it (`invited: true`) |
| `POST /api/account/:accountId/members/:userId` | manager | `role` | Only an owner makes or changes an owner, and the last one stays |
| `DELETE /api/account/:accountId/members/:userId` | manager | | An owner cannot be removed |
| `GET /api/admin/dashboard` | admin | | `stats: { users, accounts }`, `recentUsers`, `recentAccounts`, `usersByDay` |
| `GET /api/admin/accounts` | admin | list parameters | list of accounts |
| `GET /api/admin/users` | admin | list parameters | list of users with their `accounts` |
| `POST /api/admin/users` | admin | `name`, `email`, `password` (8 to 72), `role?` | `user` |
| `POST /api/admin/users/:id` | admin | `name`, `email`, `role?`, `password?` | `user` |
| `DELETE /api/admin/users/:id` | admin | | not allowed on yourself |
| `POST /api/account/:accountId/files/upload` | member | form field `file`: PDF, JPG, PNG, WebP, Word or Excel up to 10 MB | `file: { key, originalName, size, mimetype }`; the key is `uploads/<accountId>/…` |
| `GET /api/account/:accountId/files/signed-url` | member | `?key=` | `signedUrl`, valid for 1 hour |
| `GET /api/account/:accountId/files/download/*key` | member | key in the path | the file, as an attachment |
| `GET /api/backup/info` | user | | `exists`, `size`, `lastModified` |
| `POST /api/backup/upload-url` | user | | `url` for a `PUT` of the JSON, valid 10 minutes |
| `POST /api/backup/promote` | user | | the upload becomes the backup; 413 and deleted when over 20 MB |
| `GET /api/backup/download-url` | user | | `url`, `size`; `ok: false` when there is none |
| `GET /api/content/version` | public | | `version`, `generatedAt` |
| `GET /api/content/catalog` | public | | `version`, `generatedAt`, `items` |
| `POST /api/content/sign` | user | `path` of the file on S3, under `content/` | `url` (1 hour), `size` |
| `POST /api/content/reload` | admin | | `version`; rereads the catalog without a restart |
| `POST /api/iap/validate` | user | iOS: `platform`, `transactionId`, `originalTransactionId`. Android: `platform`, `purchaseToken`, `productId` | `is_premium`, `user` |
| `GET /api/iap/status` | user | | `is_premium`, `premium_until` |
| `POST /api/iap/simulate` | user | `active` (boolean) | `is_premium`, `user`; refused in production |
| `POST /api/health/sync` | user | `events: { kind, occurredAt, durationMs?, payload? }[]` (up to 500) | `accepted`; only logs for now |
| `GET /site/health` | public | | `message`; 503 when the database does not answer |
| `POST /mcp` | MCP token | a message of the Model Context Protocol | its answer, one message at a time <!-- if mcpServer server --> |
| `GET /health` | public | | `message`; 503 when the database does not answer <!-- if mcpServer server --> |

- A file belongs to the account it was sent to, and only its members
  read it. Without `AWS_*` and `S3_BUCKET` the file routes answer 503
  `filesNotConfigured`; the rest of the server runs.
- `backup`, `content`, `iap` and `health` are used only by the full
  mobile app: without it, delete those route files, their lines in
  `routes/index.ts` and their rows here. `core/iap-verify.ts` approves
  every purchase and refuses to run in production: write it before
  selling.
- Limits per minute: login 20 per IP and 5 per email (wrong passwords
  only), forgot-password 5, reset 10, refresh and social logins 60,
  writes on the public API 60; signup 10 an hour, backups 20 an hour
  per user.
- New MCP tokens: 20 an hour per user. <!-- if mcpServer server -->

<!-- end -->
<!-- if admin -->

## Admin webapp

React 19, Vite, Tailwind 4, shadcn/ui, TanStack Query, on port
{{ADMIN_UI_PORT}}.

```
ui/admin/src/
├── router.tsx        every route, grouped by layout, loaded on demand
├── layouts/          public, user, admin, account: who can enter + menu
├── pages/            one folder per layout
├── components/ui/    shadcn/ui as it came
├── components/       shared pieces, in the table below
├── hooks/queries/    one file per entity: reads and writes
├── i18n/             languages, texts, date formats
└── lib/              fetch-api, return-to, query-keys, types, formatters
```

| Need | Use |
|---|---|
| Page title, box with a title, number card | `PageHeader`, `Section`, `StatCard` (`components/page`) |
| Nothing to show, a load that failed, loading | `EmptyState`, `ErrorState` with `onRetry`, `Skeleton` |
| List with search and pages | `usePagedSearch` + `DataTable` |
| Label + input or select | `Field`, `SelectField`, with `hint` and `error` |
| What the API refused, per field | `fieldErrors(mutation.error)` (`lib/fetch-api`) |
| Roles and status | `RoleField`, `RoleBadge`, `StatusBadge` |
| Form in a modal | `Dialog`, as in `pages/admin/users.tsx` |
| "Are you sure?", success message | `useConfirm()`, `toast.success(t('…'))` |
| Dates, money, bars per day | `formatDate`, `formatCurrency`, `BarChart` |
| Another primitive | `npx shadcn@latest add <name>` |

**Add a page.** The data in `hooks/queries/use-things.ts`, with its key
in `lib/query-keys.ts` (copy `use-members.ts`). The page in
`pages/account/things.tsx`: `pages/admin/accounts.tsx` is the smallest
list, `pages/admin/users.tsx` has create, edit and delete. The route in
`router.tsx`, the menu entry in its layout, the texts in every file of
`i18n/locales/`. Colors are the theme's (`bg-primary`,
`text-muted-foreground`), defined in `src/index.css`.

```bash
cd ui/admin && npm run dev
npm run lint && npm run build
```

<!-- end -->
<!-- if site -->

## Site

Express + EJS + Tailwind, rendered on the server, on port {{SITE_PORT}}.

```
ui/site/
├── app.ts                routes, redirects, sitemap.xml, robots.txt
├── i18n/index.ts         language from the URL, what views receive
├── i18n/locales/         the texts, one file per language
├── views/partials/       head (SEO tags), header (menu) and footer
├── views/pages/          one file per page
├── styles/input.css      Tailwind, theme colors, focus and motion
├── public/js/theme.js    light, dark or system, before the page paints
└── public/               static files; css/output.css is generated
```

The texts that only you can write start with `TODO:` and say what goes
there. The site logs the ones still left every time it starts.

The default language has no prefix (`/about`), the others use theirs
(`/en/about`). `localeMiddleware` removes the prefix, so a route is
written once. Each page has one address: `/about/`, `/EN/about` and
the default language with its prefix answer a 301 to it. A first visit
to an address with no prefix goes to the language of the browser, and
the one picked in the menu (`?lang=en`) stays in a cookie. Views
receive `t()`, `hrefFor('/about')` (another page, in the current
language), `urlForLocale(locale)` (this page in that language),
`localeOptions`, `siteUrl`, `jsonLd(data)` and the store links
(`appStoreUrl`, `playStoreUrl`, empty until set in `.env`). A route can
pass `title`, `description` and `noindex` to `res.render`.

**Add a page.** `views/pages/about.ejs`, including the header and
footer like `home.ejs`; its texts in every language; in `app.ts` the
route and its path in `PUBLIC_PATHS`, which feeds the sitemap. Link to
it with `hrefFor('/about')`. Every color comes with its `dark:` pair.

**Before going live.** `/privacy` and `/terms` ship with a starter
text, not legal advice: review `privacy` and `terms` in every language
and change `LEGAL_UPDATED_ON` in `app.ts`. `public/img/og.png` is what
a shared link shows: the name, the description and the color. A
1200×630 picture of the product does better; save yours over it. The
logo and the icons are in [Icon and logo](#icon-and-logo).

```bash
cd ui/site && npm run dev
npx tsc --noEmit && npm run lint
```

<!-- end -->
<!-- if mcpServer -->

## MCP server

<!-- end -->
<!-- if mcpServer server -->

It is what AI apps (Claude, Cursor…) can do with {{PROJECT_NAME}}, over
the [Model Context Protocol](https://modelcontextprotocol.io): one more
app of the server, on the official SDK. A tool uses the same `Context`
and models as a route, and works as the person who owns the token.

```
server/
├── apps/mcp/app.ts, create-app.ts   listens; the Express app, as in the APIs
├── apps/mcp/registry.ts             the name, the guide and the list of tools
├── apps/mcp/tools/<name>.ts         one tool each: schemas and what it does
├── apps/mcp/tools/kit.ts            userTool, accountOf
├── apps/mcp/routes/                 POST /mcp, GET /health
├── apps/mcp/middlewares/            who owns the token
├── apps/mcp/explain.ts              what the model reads when a tool fails
├── apps/mcp/tunnel.ts               the way in for apps in the browser
├── apps/mcp/runtime/                the SDK put to use
├── core/models/mcp-token.ts         the tokens
└── tests/mcp/                       the tests of all of it
```

```bash
cd server
npm run dev:mcp      # port {{MCP_PORT}} (MCP_PORT in .env); ./dev.sh starts it too
npm run console -- --task=mcp-token --email=ana@example.com    # a token
```

**Make a token.** Each person makes their own, one for each AI app.
In the admin it is in the profile page. <!-- if admin -->
The console task above makes one for any user, with `--name=Claude`,
`--days=30`, `90` (the default) or `365`, and `--write`. An app of
yours can use `POST /api/user/mcp-tokens`, in the [API](#api) table.

- The token is shown once and saved as a sha256 hash.
- It only reads, and the AI app does not even see the tools that
  change something, unless it was made to change things too.
- It stops working when it expires, when it is revoked, and when the
  person's password is changed or reset.
- It opens `/mcp` and nothing of the APIs, and a login does not open
  `/mcp`.

**Use it from an AI app.** In Claude Code:

```bash
claude mcp add --transport http {{PROJECT_SLUG}} http://127.0.0.1:{{MCP_PORT}}/mcp --header "Authorization: Bearer <token>"
```

In an app with a file of MCP settings:

```json
{
    "mcpServers": {
        "{{PROJECT_SLUG}}": {
            "type": "http",
            "url": "http://127.0.0.1:{{MCP_PORT}}/mcp",
            "headers": { "Authorization": "Bearer <token>" }
        }
    }
}
```

In production the address is `https://mcp.{{DOMAIN}}/mcp`: [Production](#production). <!-- if deploy -->

**Add a tool.** Three come as examples: `list_accounts` and
`list_members` read, `rename_account` changes something.

1. A file in `apps/mcp/tools/`, copied from `list-members.ts`:
   `name` (snake_case), `about` (for a model that never saw this
   server: what it does, when to use it, what comes back), `input` and
   `output` as zod schemas, `changes` and `run(input, { context, user })`.
2. On account data, `accountOf(caller, accountId, ...roles)` first. It
   refuses who is not a member, or has none of the roles given.
3. A line in `TOOLS`, in `registry.ts`.
4. A test in `tests/mcp/`.

The SQL stays in a model, as for a route. Only what `output` declares
leaves the server. An error of the server
(`throw new NotFoundError('userNotFound')`) reaches the model as its
code and its text; any other is logged, and the model reads `internal`.

**Limits.** 30 refused tokens a minute per IP, and 300 calls a minute
per person. A body has up to 100 kB. A page in a browser never gets in:
a request with an `Origin` is refused. Each call is a line in the log
with the tool and the id of the person, never what was sent. A batch of
messages is refused, and there are no subscriptions.

**AI apps in the browser.** ChatGPT and claude.ai only take OAuth,
which this server does not have yet, and cannot reach `127.0.0.1`. For
development, a tunnel lets them in as one person:

```bash
npm run mcp:tunnel -- --email=ana@example.com
```

It asks which way the first time: the tunnel of OpenAI (only ChatGPT,
no public address), a server of yours over ssh, or Pinggy to try it
now. `--via` and `--url` answer that. Every way with a public address
has a login: pick OAuth in the app and type the code of the terminal.
The app only reads, unless you let it change things; with
`--read-only` nobody can. `--forget` disconnects every app of that
person, and `--help` has all of it. An app let in this way does not
leave with the password or the tokens: only `--forget` ends it. It listens on the port after
`MCP_PORT`, or on `MCP_TUNNEL_PORT`.

<!-- end -->
<!-- if mcpServer !server -->

`server/apps/mcp/` is what AI apps (Claude, ChatGPT, Cursor…) can do with
{{PROJECT_NAME}}, over the [Model Context Protocol](https://modelcontextprotocol.io).
It runs on the official SDK, for AI apps of the 2026-07-28 version and
of the ones before, with one registry and two transports:
stdio (the command `{{PROJECT_SLUG}}-mcp`) and Streamable HTTP at
`/mcp`.

```
server/
├── apps/mcp/app.ts          the command: flags, .env, which transport
├── apps/mcp/registry.ts     the name, the guide and every tool, resource
│                            and prompt, one line each
├── apps/mcp/tools/<name>.ts one tool each: schemas and what it does
├── apps/mcp/tools/kit.ts    all a tool imports besides packages
├── apps/mcp/resources/      one file each
├── apps/mcp/prompts/        one file each
├── apps/mcp/auth.ts,        a token or OAuth; the environment, with zod
│   config.ts
├── apps/mcp/runtime/        the SDK put to use: /mcp, /health and who
│                            gets in; the tunnel and its login
├── core/                    what every app of the server shares: the
│                            log, the .env, and what tools read from
├── tests/mcp/               the tools, an MCP client over stdio and
│                            HTTP, the HTTP rules, OAuth
└── notes/                   the example data of the example tools
```

```bash
cd server
npm run dev:mcp      # HTTP on 127.0.0.1:{{MCP_PORT}}, restarts on change
npm run build        # dist/, what the command runs
npm start            # stdio, as an AI app starts it
npm run start:http   # HTTP, built
npm run typecheck && npm run lint && npm test
```

**Add a tool.** Copy a file of `apps/mcp/tools/`: `count-words.ts` is
pure, `find-notes.ts` reads through `core/`, `read-note.ts` also fails
with a `ToolError` and marks what it read with `untrusted()`. In it:
`name` (snake_case), `about` (for a model that never saw this server:
what it does, when to use it, what comes back, what comes next),
`input` and `output` as zod schemas, `run`, and `changes: true` on a
tool that writes. Then its line in `tools` of `apps/mcp/registry.ts`,
and its test in `tests/mcp/`, where `e2e.test.ts` checks it as an MCP
client sees it. A tool gets what it needs as arguments of its factory
(`findNotes(notes)`), built once in `makeRegistry()`; what two tools
need is a file in `core/`, as `core/notes.ts`, exported as a type
from `kit.ts`. A resource is a file in `apps/mcp/resources/` and a
prompt one in `apps/mcp/prompts/`, each with its line in the registry.
Delete the three examples and `notes/` when you have your own.

**Use it from an AI app.** `./install.sh` built it, and `npm link` in
`server/` gives the command. An app that runs a command (Claude Desktop,
Claude Code, Cursor), in its MCP settings:

```json
{
    "mcpServers": {
        "{{PROJECT_SLUG}}": { "command": "{{PROJECT_SLUG}}-mcp" }
    }
}
```

In Claude Code: `claude mcp add {{PROJECT_SLUG}} -- {{PROJECT_SLUG}}-mcp`.
With no `npm link`, the command is `node` and the args are the full
path of `server/bin/{{PROJECT_SLUG}}-mcp.cjs`. Variables go in an `env`
object next to `command`, or in `server/.env`. An app that connects to an
address:

```json
{
    "mcpServers": {
        "{{PROJECT_SLUG}}": {
            "type": "http",
            "url": "http://127.0.0.1:{{MCP_PORT}}/mcp",
            "headers": { "Authorization": "Bearer <the token>" }
        }
    }
}
```

In Claude Code:
`claude mcp add --transport http {{PROJECT_SLUG}} http://127.0.0.1:{{MCP_PORT}}/mcp`.
The `headers` line is for when a token is set.

**ChatGPT and claude.ai in the browser.** They run on someone else's
servers, so they cannot reach `127.0.0.1`. With no server to host it:

```bash
{{PROJECT_SLUG}}-mcp tunnel
```

It asks which way the first time: the tunnel of OpenAI (only ChatGPT,
no public address), a server of yours over ssh, or Pinggy to try it
now. Nothing to install and no port to open. Every way with a public
address has a login: pick OAuth in the app and type the code of the
terminal. The app only gets the tools that change nothing, unless you
check the box; `--read-only` takes the box away. `--forget` disconnects
every app. `{{PROJECT_SLUG}}-mcp tunnel --help` has all of it. What it
keeps is in `~/.config/{{PROJECT_SLUG}}-mcp/tunnel`, readable only by you.

**HTTP is closed with nothing set.** It listens on 127.0.0.1, refuses
a `Host` that is not this computer (DNS rebinding) and an `Origin` of
another site, reads only `application/json` up to 1 MB, sends no CORS
header, and `GET /health` says `{ ok, app }` and nothing else. Each
request is answered with JSON by a server of its own: there is no
stream and no session to keep.

| Variable | Default | What it does |
|---|---|---|
| `{{ENV_PREFIX}}_MCP_HOST` | `127.0.0.1` | Where it listens |
| `{{ENV_PREFIX}}_MCP_PORT` | `{{MCP_PORT}}` | The port |
| `{{ENV_PREFIX}}_MCP_TOKEN` | none | 32+ characters (`openssl rand -hex 32`). With it, `/mcp` needs `Authorization: Bearer <token>`, compared in constant time |
| `{{ENV_PREFIX}}_MCP_OAUTH_ISSUER` | none | The authorization server, as its tokens name it in `iss`. With it, `/mcp` needs one of its access tokens |
| `{{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE` | none | The public address of this server (`https://mcp.{{DOMAIN}}/mcp`): the `aud` a token must carry |
| `{{ENV_PREFIX}}_MCP_ALLOWED_HOSTS` | none | Host names it also answers on, with commas: the domain a proxy serves it under |
| `{{ENV_PREFIX}}_MCP_ALLOWED_ORIGINS` | none | Browser origins that may call it, with commas. Only these get CORS headers |
| `{{ENV_PREFIX}}_MCP_MAX_BODY_KB` | `1024` | The longest request |
| `{{ENV_PREFIX}}_MCP_NOTES_DIR` | `notes` | The folder of the example tools |
| `DEBUG` | none | With any value, what only matters while looking for a problem is in the log too, as the calls to `/health` |

They are read from the environment, then from `server/.env`. A host that
is not this computer, or any name in `ALLOWED_HOSTS`, needs the token
or OAuth, or it does not start; the two together do not start either.

**OAuth.** This server is the resource, never the authorization
server: point it at one you already have (Auth0, Keycloak, WorkOS,
Entra…) with the two variables. It then serves
`/.well-known/oauth-protected-resource`, answers a request without a
valid token with 401 and a `WWW-Authenticate` that names that
document, and accepts a JWT access token signed by a key of the
issuer's JWKS (found through its metadata), with that `iss`, that
`aud` and an `exp` still ahead. The AI app does the rest with the
authorization server on its own.

**Publish it.** `server/` is a package of its own: `npm publish` in it
runs the checks and the build first (`prepublishOnly`) and ships
`bin/`, `dist/` and `notes/`. Then anyone uses it with
`{ "command": "npx", "args": ["-y", "{{PROJECT_SLUG}}-mcp"] }`.
To host it, see [Production](#production): `https://mcp.{{DOMAIN}}/mcp`. <!-- if deploy -->

<!-- end -->
<!-- if mobile -->

## Mobile app

Expo + React Native + TypeScript, in `mobile/{{PROJECT_SLUG}}/`.

<!-- end -->
<!-- if fullApp -->

```
App.tsx                   providers, fonts, splash, content sync
src/config.ts             API address and what is on (logins, purchases)
src/routes/               navigation, its types, navigation.ts
src/pages/                onboarding, auth, main
src/contexts/             Auth (login, tokens, premium), Theme, Dialog
src/services/api.ts       every call to the API (fetch-api.ts)
src/services/db/          SQLite and its migrations
src/services/             backup, content, iap, health, notifications
native/, plugins/         Swift and Kotlin sources, Expo config plugins
src/theme/                colors.ts: the skins; contrast.ts and its test
src/components/ui/        T, Screen, Card, Row, Button…: the UI kit
src/components/           Sheet, ToastConfig, pickers
src/utils/                date, async, haptics, responsive
src/i18n/locales/         texts, one file per language
```

<!-- end -->
<!-- if localApp -->

```
App.tsx                   opens the database, then renders the routes
src/routes/               tabs and stack, typed params, navigation.ts
src/pages/                Home (example CRUD), Settings
src/services/db/          SQLite connection and migrations
src/services/items.ts     the SQL of the `items` table
src/services/prefs.ts     small JSON values
src/hooks/useQuery.ts     read from a service, read again after a write
src/contexts/             Theme (skin + mode), Dialog
src/theme/                colors.ts: the skins; contrast.ts and its test
src/components/ui/        T, Screen, Card, Row, Button…: the UI kit
src/components/           Sheet, ToastConfig, pickers
src/utils/                date, async, haptics, responsive
src/i18n/locales/         texts, one file per language
```

<!-- end -->
<!-- if mobile -->

```bash
cd mobile/{{PROJECT_SLUG}}
npm run ios                             # or android; npm run start later
npm run typecheck && npm run lint && npm test
./scripts/db.sh "SELECT 1"              # from the root: the simulator's
                                        # database; --path for a GUI
```

<!-- end -->
<!-- if fullApp -->

People use the app without an account; signing in adds sync and
premium. First time: Welcome, Onboarding, FirstAction. Afterwards five
tabs (Home, Explore, Action, Library, Profile), with the login as a
modal opened from Profile or from a `PremiumGate`.

**Add a screen.** `src/pages/main/Thing.tsx`, typed with
`NativeStackScreenProps<ParamList, 'Thing'>` and built from
`components/ui`; its params in `src/routes/types.ts`, its entry in
`src/routes/index.tsx`, its texts in every language.

**Add data.** A table in `src/services/db/migrations.ts`, listed in
`USER_TABLES` (the user's: erased on logout, saved in the backup) or
`SHARED_TABLES` (a cache that can be downloaded again); a folder in
`src/services/` with the reads and writes; calls to the API in
`services/api.ts`.

<!-- end -->
<!-- if fullApp server -->

**Login.** The tokens are kept in the Keychain and the Keystore
(`expo-secure-store`), and Android backups are off (`allowBackup`).
Email and password work out of the box; the rest needs setup in
`server/.env`.
Apple: `APPLE_BUNDLE_ID={{IOS_BUNDLE_ID}}`, and the "Sign in with <!-- if apple -->
Apple" capability in Xcode and in the Apple Developer portal. <!-- if apple -->

<!-- end -->
<!-- if fullApp server google -->

Google: a *Web* OAuth client in the Google Cloud console, with the
redirect address `http://localhost:{{API_PORT}}/api/auth/google/callback`
(and the production one) added to it, then `GOOGLE_WEB_CLIENT_ID`,
`GOOGLE_WEB_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and
`MOBILE_SCHEME={{MOBILE_SCHEME}}`. The API talks to Google and returns
through `{{MOBILE_SCHEME}}://auth` with a code that lives 60 seconds;
the app trades it for the tokens with the verifier only it has
(`src/services/pkce.ts`). The secret never enters the app, and no
token travels in a URL.

<!-- end -->
<!-- if fullApp iap -->

**Purchases.** Create the products in both stores with the ids in
`src/services/iap`, and wrap what is paid in `<PremiumGate>`.
Write `server/core/iap-verify.ts` before selling; to test without a <!-- if server -->
store, `POST /api/iap/simulate`. <!-- if server -->

<!-- end -->
<!-- if fullApp !iap -->

**Purchases are off** (`IAP_ENABLED` in `src/config.ts`), so
`PremiumGate` shows everything unlocked. To turn them on:
`npx expo install expo-iap`, add `"expo-iap"` to the plugins and
`com.android.vending.BILLING` to the Android permissions in `app.json`,
load it with `try/require` in `src/services/iap/index.ts` and set
`IAP_ENABLED` to `true`.

<!-- end -->
<!-- if localApp -->

**Add a table.** A migration appended to
`src/services/db/migrations.ts`, a service copied from
`src/services/items.ts`, and in the screen
`const { data, mutate } = useQuery(listThings);`.

**Add a screen.** `src/pages/Thing.tsx`, copied from `Home.tsx`; its
params in `src/routes/types.ts`, its entry in `src/routes/index.tsx`,
its texts in every language.

<!-- end -->
<!-- if mobile -->

**Look.** People pick a skin and light, dark or system in the settings.
The skins are in `src/theme/colors.ts`; the first one comes from the
project color (`umpordez set color <hex>` changes it everywhere).
`npm test` checks every skin and mode against WCAG 2.2. The icon and
the splash are in [Icon and logo](#icon-and-logo). On an Android tablet
the pages stay a centered column; the iPad runs the iPhone layout
while `ios.supportsTablet` is `false` in `app.json`.

**Ratings.** The app asks for a store rating with the system sheet,
only where you call `noteHappyMoment()`
(`src/services/review-prompt.ts`): not in the first 3 days, not after
an error, 90 days apart, 3 a year. "Rate the app" in the settings shows
once `APP_STORE_ID` (the number in App Store Connect → App Information
→ Apple ID) and `PLAY_PACKAGE` are filled in `src/config.ts`.

**Native code.** `ios/` and `android/` are generated by
`./scripts/prebuild.sh` and are yours from then on. A bare
`expo prebuild` recreates both and deletes what you wrote there; the
script never does, unless you pass `--recreate`. Expo decides the
version of every native package: `npx expo install <pkg>` to add one,
`npx expo install --check` to verify. A package whose native side Expo
Go lacks is loaded with `try/require`.

<!-- end -->
<!-- if fullApp -->

**Notifications** use our own Swift and Kotlin (`native/`), because a
tap on a cold start has to be kept before JavaScript is up: after the
first prebuild run `./scripts/install-native.sh`, which copies the
sources and prints the edits to make by hand in `AppDelegate.swift`,
`MainActivity.kt`, `MainApplication.kt` and `AndroidManifest.xml`.
`native/cookbook/` has a minimal module for each platform and the
attributes of a Live Activity, which needs iOS 16.1, a widget extension
target and an App Group shared with the app.

**Signing.** Pick the team in Xcode and turn on the same capabilities
(Sign in with Apple, HealthKit, Push) for `{{IOS_BUNDLE_ID}}` in the
Apple Developer portal; on Android, a release keystore referenced in
`android/app/build.gradle`, its passwords in
`~/.gradle/gradle.properties`. `SPLASH_ANIMATED` in `src/config.ts`
turns the animated opening on.

<!-- end -->
<!-- if mobile -->

**Android.** `app.json` blocks three permissions the app does not use
(shared storage, drawing over other apps): remove one from
`android.blockedPermissions` when a package needs it. Code shrinking
(R8) is off; turn it on in the `expo-build-properties` entry only when
you can test the release build on a phone, screen by screen.

## Scripts

All in `scripts/`, run from the project root. Each one has `--help`.

| Script | What it does |
|---|---|
| `prebuild.sh` | `expo prebuild` that never deletes native code. Before any native build |
| `install-native.sh` | Copies `native/` into `ios/` and `android/`, prints the edits to make by hand <!-- if fullApp --> |
| `run-ios.sh` | The app on your iPhone in Release, without Xcode, from any folder with `umpordez run ios`: `--debug`, `--simulator`, `--device "Name"`, `--clean` |
| `bump-version.sh` | Moves the version in every file that holds it: `patch`, `minor`, `major` or `<version> <build>` |
| `db.sh` | The app's SQLite database on the booted simulator |
| `brand.sh` | Changes the icon, the splash and the logo: [Icon and logo](#icon-and-logo) |
| `pre-release.mjs` | Prepares a version, all but the binary: number, changelog, release notes in every language, App Store texts <!-- if storeKit --> |
| `archive-ios.sh` | The iOS archive, opened in Xcode's Organizer; `--upload` sends it to App Store Connect <!-- if storeKit --> |
| `submit-review.mjs` | `umpordez release mobile`: checks both stores, sends the version for review, tags it and publishes it on GitHub. `--dry`, `--ios`, `--android`, `--rollout <percent>`, `--no-github` <!-- if storeKit --> |
| `github-release.mjs` | `umpordez release github`: [Publish a version on GitHub](#publish-a-version-on-github) |
| `store-creatives.mjs` | The App Store header and search images: `--dry`, `--check`. `store-listing.mjs` and the pre-release call it <!-- if storeKit --> |
| `store-listing.mjs` | Sends the store pages: `--ios`, `--android`, `--dry`, `--check`; `--pull` writes what they have now <!-- if storeKit --> |
| `release.sh` | The preflight, then the next step for each store. `--listing` sends texts and images, `--android` builds and submits <!-- if storeKit --> |
| `release-preflight.sh` | Read-only checks before a store build; `--quick` skips the slow ones <!-- if storeKit --> |
| `check-store.mjs` | Limits, keywords, languages and files of the listings <!-- if storeKit --> |
| `play-listing.mjs` | The Play listing through its API: `--dry`, `--check`, `--start` and `--notes <versionCode>` <!-- if storeKit --> |
| `build-android.sh`, `release-android.sh` | The `.aab` (or `--apk --install`); build, submit to the internal track, release notes <!-- if storeKit --> |
| `shots.sh` and `shots/` | Store screenshots in every language: [STORE.md](./STORE.md#screenshots) <!-- if storeKit --> |
| `setup.sh`, `deploy.sh` | The production server: [Production](#production) <!-- if deploy --> |

<!-- end -->
<!-- if deploy -->

## Production

Compiled on your machine, pushed as a build, pulled and started on the
server. One Linux machine with Node is enough: on Ubuntu and Debian,
`setup.sh` installs nginx and certbot when they are missing.
It also needs PostgreSQL, an SMTP account and an S3 bucket. <!-- if server -->

```bash
umpordez builds <git url>             # once: starts ../builds, and saves the address
umpordez build                        # your machine: compile, number, tag, push
./scripts/setup.sh                    # the server, once and when misc/systemd changes
./scripts/cert.sh --check             # the server: the certificate and its renewal
./scripts/deploy.sh                   # the server: pull, install, restart, check
./scripts/deploy.sh --build 12        # go back to build 12
```

| Host | Serves | Unit |
|---|---|---|
| `{{DOMAIN}}` | `ui/site`, port {{PROD_SITE_PORT}} | `{{PROJECT_SLUG}}-site` <!-- if site --> |
| `app.{{DOMAIN}}` | the admin webapp, static files nginx reads from the builds | none <!-- if admin --> |
| `api.{{DOMAIN}}` | `server/apps/api`, port {{PROD_API_PORT}} | `{{PROJECT_SLUG}}-api` <!-- if server --> |
| `api-site.{{DOMAIN}}` | `server/apps/site-api`, port {{PROD_SITE_API_PORT}} | `{{PROJECT_SLUG}}-site-api` <!-- if server --> |
| `mcp.{{DOMAIN}}` | `server/apps/mcp`, port {{PROD_MCP_PORT}} | `{{PROJECT_SLUG}}-mcp` <!-- if mcpServer server --> |
| `mcp.{{DOMAIN}}` | `server/apps/mcp`, over HTTP, port {{PROD_MCP_PORT}} | `{{PROJECT_SLUG}}-mcp` <!-- if mcpServer !server --> |

On the server everything is under `/apps/{{PROJECT_SLUG}}`: `app/` (the
clone of this repository), `builds/` (the builds repository), `log/`
(rotated weekly or at 10 MB) and `backup/` (what `setup.sh` replaced).
The units are in `/etc/systemd/system`. You clone `app/`, and `setup.sh`
makes the rest. On a new server, first make `/apps` yours:
`sudo install -d -o $USER /apps`.

Three rules, each from a deploy that went wrong:

1. The certificate comes before the file that names it. nginx
   refuses a site whose certificate does not exist, and then no site
   of the server reloads. So `nginx-http.conf` goes in first, the
   certificate is asked with `certbot certonly`, and only then
   `nginx.conf`. `nginx -t` runs before any reload.
2. A unit is valid as it is. It has a real user and path of node
   (today `{{SERVER_USER}}` and `{{NODE_PATH}}`), so copying one by
   hand works. `setup.sh` writes the server's own only when they
   differ.
3. What must be right for a service to come up is in its unit:
   production mode, the port nginx points at and, for a site, its
   public address. They win over `.env`, which is for secrets.

Details of the project, changed on your machine before a build:
`umpordez set server-user <user>`, `node-path <path>`,
`builds-repo <git url>`, `builds-dir <path>`, `prod-site-port <port>` (also `prod-api-port`,
`prod-site-api-port` and `prod-mcp-port`, for a server shared with
other projects).

**First deploy.** A DNS record for every host in the table and no
other (one name that does not resolve fails the whole certificate), a
private git repository for the builds with a deploy key on the server,
the ports free.
A PostgreSQL role and database: <!-- if server -->
`sudo -u postgres createuser --pwprompt {{DB_USER}}`, then <!-- if server -->
`sudo -u postgres createdb --owner {{DB_USER}} {{DB_NAME}}`. <!-- if server -->
Then one build pushed, and on the server:

<!-- end -->
<!-- if deploy server -->

```bash
git clone <this repository> /apps/{{PROJECT_SLUG}}/app
cd /apps/{{PROJECT_SLUG}}/app
./scripts/setup.sh
nano /apps/{{PROJECT_SLUG}}/builds/server/.env    # DB_*, EMAIL_*, AWS_*, S3_BUCKET
./scripts/deploy.sh
cd /apps/{{PROJECT_SLUG}}/builds/server
node console/index.js --task=seed-admin --email=<you>    # prints the password once
```

<!-- end -->
<!-- if deploy !server -->

```bash
git clone <this repository> /apps/{{PROJECT_SLUG}}/app
cd /apps/{{PROJECT_SLUG}}/app
./scripts/setup.sh
./scripts/deploy.sh
```

<!-- end -->
<!-- if deploy -->

`setup.sh` asks for the builds repository when the project has none
saved. The services run as you, unless `server-user` says otherwise. On
a server with other projects it looks at the ports of their units
first: when one is taken it changes nothing and prints the
`umpordez set` with a free port.

It can run again: what is there stays. It checks DNS before
asking for the certificate and puts the previous nginx file back when
`nginx -t` fails.

**The nginx site is a link** to `misc/nginx.conf` of the clone:
`sites-enabled/{{DOMAIN}}` → `sites-available/{{DOMAIN}}` →
`/apps/{{PROJECT_SLUG}}/app/misc/nginx.conf`. A `git pull` brings a new one
and `deploy.sh` tests it and reloads, through `scripts/nginx.sh`. A
linked file that is wrong would stop the reload of every site of the
server, the one of a renewal included, so the last file that passed
is kept in `backup/{{DOMAIN}}.good` and takes the place of the link
until the new one passes. Edit it in the repository, never in
`/etc/nginx`. When the clone moves, run `setup.sh` from the new place.

**On AWS** (EC2, Ubuntu): the security group lets TCP 80 and 443 in
from anywhere, and the DNS records point at an Elastic IP, because the
other public address changes when the instance stops. `setup.sh` knows
it is on EC2: it says when a host points somewhere else, and names the
security group when certbot fails.

**The certificate** is one, from Let's Encrypt, for every host in the
table. `setup.sh` gets it through `scripts/cert.sh`, which also runs
alone. certbot renews it with a systemd timer and reloads nginx.
Certificates last 90 days, 64 from February 2027 and 45 from February
2028, and no email warns that one is ending. So `deploy.sh` ends with
`cert.sh --check`: the certificate nginx really serves for each host,
its end date and the timer. It needs no sudo and ends with an error
when something is wrong, so a cron or a monitor can run it too.
`cert.sh --renew-test` rehearses a renewal: run it once, after the
first `setup.sh`.

The certbot of Ubuntu works. The snap, which
[certbot recommends](https://certbot.eff.org/instructions?ws=nginx&os=snap),
is newer and also asks Let's Encrypt when to renew. Have only one of
the two.

<!-- end -->
<!-- if deploy server -->

It writes `builds/server/.env` (mode 600) from `.env.sample` with the
production addresses (`https://app.`, `api.`, `api-site.{{DOMAIN}}`),
`TRUST_PROXY=1` and a new `JWT_TOKEN_SECRET`; the rest is yours. In
production the server also refuses to start with an admin whose
password is a known default (`admin123`…). No build touches a `.env`:
a new key in `.env.sample` is added on the server before the deploy.
`GOOGLE_REDIRECT_URI` there is the `https://api.{{DOMAIN}}` one. <!-- if fullApp -->

<!-- end -->
<!-- if deploy mcpServer server -->

The MCP server is the same build with the same `.env`, one more unit.
An AI app connects to `https://mcp.{{DOMAIN}}/mcp` with a token.
Make it in the profile page of the admin, or on the server: <!-- if admin -->
Make it on the server: <!-- if !admin -->
`node console/index.js --task=mcp-token --email=<you>` in
`/apps/{{PROJECT_SLUG}}/builds/server`.

<!-- end -->
<!-- if deploy mcpServer !server -->

It writes `builds/server/.env` (mode 600) with a new
`{{ENV_PREFIX}}_MCP_TOKEN`: the MCP server is on the internet, so it
asks for it. An AI app connects to `https://mcp.{{DOMAIN}}/mcp` with
`Authorization: Bearer <that token>`. For OAuth, empty the token there
and set `{{ENV_PREFIX}}_MCP_OAUTH_ISSUER` and
`{{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE=https://mcp.{{DOMAIN}}/mcp`. The
unit keeps it on 127.0.0.1 behind nginx, answers only as
`mcp.{{DOMAIN}}`, and runs with a read-only file system and no
privileges.

<!-- end -->
<!-- if deploy site mobile -->

Once the app is published, `APP_STORE_ID` and `PLAY_STORE_ID` go in
`/apps/{{PROJECT_SLUG}}/builds/ui/site/.env`, then
`sudo systemctl restart {{PROJECT_SLUG}}-site`.

<!-- end -->
<!-- if deploy -->

**Every deploy after** is the build, then `git pull` and `deploy.sh`
in `/apps/{{PROJECT_SLUG}}/app` on the server (`setup.sh` first when
`misc/systemd` changed). It installs dependencies only when a lockfile changed,
runs the migrations, <!-- if server -->
restarts the units and fetches every address, from the process and
through nginx. When one is not a 200 it ends with an error that says
where to look. `--local` skips the public half.

**One piece can go alone.** `umpordez release <piece>` on your machine
builds only that piece, as `umpordez build` does, and pushes the
build. It never connects to the server: it ends with the line to run
there, and warns when this repository has commits that are not pushed,
since the server pulls it too.

```bash
umpordez release <piece>               # your machine
cd /apps/{{PROJECT_SLUG}}/app && git pull && ./scripts/deploy.sh --only <piece>
```

| Piece | What `deploy.sh --only` does with it |
|---|---|
| `api` | Runs the migrations, restarts the units of the two APIs, fetches `api.` and `api-site.{{DOMAIN}}` <!-- if server --> |
| `site` | Restarts the unit of the site, fetches `{{DOMAIN}}` <!-- if site --> |
| `admin` | Static files, with no unit to restart: fetches `app.{{DOMAIN}}` <!-- if admin --> |
| `mcp` | Restarts the unit of the MCP server, fetches `mcp.{{DOMAIN}}` <!-- if mcpServer --> |

It pulls the builds and installs the dependencies of that piece when
its lockfile changed. The pull is of the whole builds repository, so a
build of another piece that was pushed arrives too: files that nginx
serves from disk are live at once, and the other processes keep what
they had loaded until their own deploy. `umpordez release server` builds every piece, for
the plain `./scripts/deploy.sh`, and `umpordez build --only <piece>` is
the build alone. `umpordez push builds` sends the last build again,
when it did not reach the remote. `--only` does not go with `--build <n>`: a build is
the whole repository, so going back takes every piece.

<!-- end -->
<!-- if deploy server -->

Before a migration that deletes or rewrites data:
`pg_dump {{DB_NAME}} | gzip > ~/{{DB_NAME}}-$(date +%F-%H%M).sql.gz`.
Going back with `--build <n>` runs no migration: roll back first
(`./knex.sh migrate:rollback` in the builds, while the newer build is
checked out), or restore the dump.

<!-- end -->
<!-- if deploy -->

**When it does not come up.**

| It says | What happened |
|---|---|
| `nginx -t`: cannot load certificate | `nginx.conf` went in before the certificate. `sudo rm /etc/nginx/sites-enabled/{{DOMAIN}}`, `sudo nginx -t`, then `./scripts/setup.sh` |
| certbot fails for one name | No DNS record, or it points elsewhere (`getent hosts <name>`). Five failures in an hour lock the name out. By hand: `sudo certbot certonly --webroot -w /var/www/html --installer nginx --cert-name {{DOMAIN}} {{CERTBOT_NAMES}}` |
| `cert.sh --check`: ends in less than 10 days | The renewal is failing: `./scripts/cert.sh --renew-test` says why. If `sudo certbot certificates` shows a later date, nginx did not reload: `sudo systemctl reload nginx` |
| certbot times out | Port 80 is closed from outside: the security group on AWS, `sudo ufw status`, the panel of the provider |
| A unit ends with `status=217/USER` or `203/EXEC` | Its user or its path of node does not exist on this server: `./scripts/setup.sh`, or `umpordez set server-user` and `node-path` |
| The process answers and the public address does not | nginx points at another port, or the installed site is not `misc/nginx.conf`: `sudo nginx -T`, then `./scripts/setup.sh` |
| The site runs and nginx answers 502 | It came up on the wrong port: the installed unit is an older copy. `systemctl show {{PROJECT_SLUG}}-site -p Environment`, then `setup.sh` and `deploy.sh` <!-- if site --> |
| An API unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/api.log` names the keys of `.env` that are missing or still the sample <!-- if server --> |
| `/api/status` answers 503 | The database does not answer: `DB_*` in `.env`, `systemctl status postgresql` <!-- if server --> |
| The MCP unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/mcp.log` says which variable is wrong: usually no token and no OAuth in `builds/server/.env` <!-- if mcpServer !server --> |
| The MCP unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/mcp.log`. It reads the same `builds/server/.env` as the API, so the reason is usually the same one <!-- if mcpServer server --> |
| An AI app gets a 401 from `mcp.{{DOMAIN}}` | Its token expired or was revoked, or the person changed the password: make another <!-- if mcpServer server --> |

Logs: `tail -f /apps/{{PROJECT_SLUG}}/log/*.log`, and
`journalctl -u '{{PROJECT_SLUG}}-*'`. Each unit has a memory cap
(`MemoryHigh`, `MemoryMax` and the V8 heap, in its file): a leak
restarts that process and never takes the others down. nginx does TLS,
the redirect to HTTPS and HSTS, and passes every path to the apps
(`/robots.txt` and `/sitemap.xml` are routes, not files).

A unit sees the disk read-only except `log/`: a process that writes
somewhere else needs a `ReadWritePaths=` line. nginx answers 404 to
every dotfile, limits the login routes per address and keeps reset and
verify tokens out of its access log. The `Content-Security-Policy`
allows scripts only from files of the same host: an inline `<script>`
or one of another host does not run until the policy names it.

<!-- end -->
<!-- if mobile -->

## Release the app

<!-- end -->
<!-- if storeKit -->

Five commands, from any folder of the project. Each one is a script of
`scripts/` and has `--help`. Only `release mobile` sends a version for
review, and it asks first:

```bash
umpordez pre-release                # or patch, minor, major
umpordez push ios
umpordez push android
umpordez release mobile             # for review, in both stores
umpordez store-listing              # only the pages, with no version
```

1. `pre-release` prepares everything but the binaries. It bumps the
   version, moves `[Unreleased]` of [CHANGELOG.md](./CHANGELOG.md) under
   it, writes the release notes of both stores in every language (with
   the `claude` command when you have it, or from `--notes <file>`),
   shows them to you, runs the preflight, commits, and sends the texts
   to the App Store. On Google Play it opens the version as a draft on
   the testing track, with its notes, and sends the texts and images of
   the page. `--dry` only shows it. A version that was cut
   and never got to the App Store is taken up again; `patch`, `minor`
   or `major` asks for a new number.
2. `push ios` runs `pod install`, builds the archive and sends it to
   App Store Connect, with no Xcode open. The account is the one of
   Xcode → Settings → Accounts. `umpordez archive` stops before sending
   and opens the Organizer. In Xcode by hand, open the
   `.xcworkspace`, never the `.xcodeproj` (that one fails with
   "Expo.modulemap not found").
3. `push android` builds the `.aab` and sends it to the internal
   track with its notes. The first release of a new app is uploaded by
   hand in the Play Console. `umpordez push` alone runs the two in a
   row, iOS first; it stops at the first that fails, and the end says
   what was sent and what was not.
4. `release mobile` checks that everything is committed, that both stores have
   this version with its build, and that the notes there are the ones
   here. With one problem it sends nothing. Then it updates the notes
   that differ, attaches the build, sends to review in the App Store,
   puts the versionCode in production on Google Play (`--rollout 20` for
   20% of the people) and tags the commit of the release. Then it
   pushes the tag and creates the release on GitHub, as in
   [Publish a version on GitHub](#publish-a-version-on-github). When it
   cannot, the plan says why before it asks, the stores go on and
   `umpordez release github` does it later. `--no-github` keeps the tag
   on your machine. `--dry` only
   checks, and a second run skips what was sent. It enters the App
   Store with the Apple login of `eas`, so there is nothing to set up;
   an App Store Connect API key, in `eas.json` or in the `.env` of the
   app (`.env.sample` has the names), takes the login away. The age rating is answered in App Store Connect.
   The App Store keeps the page with the version. Google Play does not:
   its page goes public when Google approves it. With Managed publishing
   on (Play Console → Publishing overview) it waits for your click, with
   the build.
5. `store-listing` is only for a page that changes with no new version.

To replace a build that was uploaded, bump only the build with
`./scripts/bump-version.sh <version> <build>`: a number a store has
seen can never be used again. `./scripts/release.sh` runs only the
preflight and says what is next.

Translated iOS permission texts (Expo's `locales/<code>.json`) go under
the `"ios"` key of each file: at the top level the Android release
build stops at `lintVitalRelease`. The listings, the screenshots, what
only the consoles do and the checklist of a first release are in
[STORE.md](./STORE.md).

<!-- end -->
<!-- if mobile !storeKit -->

`./scripts/bump-version.sh patch` updates the version everywhere it is
written. iOS: archive in Xcode from the `.xcworkspace`, or
`eas build --platform ios`. Android: `eas build --platform android`.

<!-- end -->

## Publish a version on GitHub

```bash
umpordez release github             # the newest version of the changelog
umpordez release github 1.2.3       # that version
umpordez release github --all       # every version with no release yet
```

It pushes the tag `v<version>`, creating it when there is none, and
creates the release on GitHub. The description is the section of that
version in [CHANGELOG.md](./CHANGELOG.md), with a link that compares it
to the tag before. A release that is already there is skipped, and
`--dry` only shows what it would do.

It needs `gh` installed and logged in (`gh auth login`), `origin` on
GitHub and the commit of the version already pushed: it never pushes a
branch. A new tag goes on the commit named `<version>: ...` or
`release <version>`, or on `--at <commit>`. The script is
`scripts/github-release.mjs`, and `--help` has the other flags.

<!-- if brand -->

## Icon and logo

Drawn from the name and the color, the same on any machine:

- `mobile/{{PROJECT_SLUG}}/assets/`: the icon for iOS and both stores, the Android one in three layers (front, back and the one-color version for themed icons), the notification icon, the splash and a Play feature graphic. <!-- if mobile -->
- `ui/site/public/`: `favicon.svg` and `.ico`, `img/logo.svg` (the header), `img/og.png` and the icons `site.webmanifest` lists. <!-- if site -->
- `ui/admin/public/logo.svg`: the mark in the header and the tab. <!-- if admin -->

To change it, run `./scripts/brand.sh`: it asks what to change (the
style, the mark, the color, or your own logo file), draws everything
again and says what to do next. The flags skip the questions:

```bash
./scripts/brand.sh --style tile         # monogram, tile, wordmark or serif
./scripts/brand.sh --mark spark         # a drawing (--help lists them) or 3 letters
./scripts/brand.sh --color 0f766e       # the project's color, theme included
./scripts/brand.sh --logo ~/logo.svg    # your own logo: SVG or PNG, square, transparent around it
./scripts/brand.sh --logo none          # back to the drawn one
```

Your logo is saved as `brand/logo.svg` (or `.png`): commit it, every
file is made from it. The one that was there is kept next to it. An
image you replaced by hand stays and is listed; `--all` draws over it.

<!-- end -->
