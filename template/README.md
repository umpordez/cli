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
a native package. On a connected iPhone: `./scripts/app/run-ios.sh`.

<!-- end -->

## What was created

Each app is an npm package of its own. They talk over HTTP and never
import each other.

| Folder | What it is |
|---|---|
| `server/` | Express + PostgreSQL: two APIs over one `core/`. Login, accounts with roles, uploads, emails <!-- if server --> |
| `server/apps/mcp/` | MCP server: what AI apps can do here, as the person who connected them: [MCP server](#mcp-server) <!-- if mcpServer server --> |
| `shared/` | Types of what the API answers, for the server <!-- if server !admin --> |
| `shared/` | Types of what the API answers, for the server and the admin <!-- if server admin --> |
| `ui/admin/` | React webapp: dashboard, users, accounts, members, profile <!-- if admin --> |
| `ui/site/` | Public site, rendered on the server, SEO ready <!-- if site --> |
| `server/` | MCP server, `apps/mcp/` over `core/`: tools, a resource and a prompt for AI apps, over stdio and HTTP: [MCP server](#mcp-server) <!-- if mcpServer !server --> |
| `mobile/{{PROJECT_SLUG}}/` | Expo app: onboarding, login, offline SQLite, backup, notifications <!-- if fullApp --> |
| `mobile/{{PROJECT_SLUG}}/` | Expo app that works offline, data in SQLite on the device, no login <!-- if localApp --> |
| `scripts/` | Run on a device, version bump, the database: [Scripts](#scripts) <!-- if mobile --> |
| `scripts/deploy/` | `setup.sh` and `deploy.sh`, for the production server <!-- if deploy !mobile --> |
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
├── core/                  errors, email, s3, logger, redact, env.ts and
│                          config.ts (checks .env)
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
- Every line of one request starts with the same `r=<id>`, and its
  answer has that id in `X-Request-Id`. A call the server makes over
  HTTP (`fetch`, or an SDK as the one of S3) is a `{out}` line on its
  own, by `core/outgoing-log.ts`: the host and the path, how it ended
  and how long it took.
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
| `POST /api/auth/apple/nonce` | public | | `nonce` to give Apple: 10 minutes, one use <!-- if apple server --> |
| `POST /api/auth/apple/mobile` | public | `id_token` (with that nonce), `firstName?`, `lastName?` | `user`, tokens <!-- if apple server --> |
| `GET /api/auth/google/app` | public | `?challenge=`: base64url SHA-256 of a verifier the app keeps | redirect to Google, with a signed state <!-- if google server --> |
| `GET /api/auth/google/callback` | public | called by Google | redirect to `{{MOBILE_SCHEME}}://auth?code=…` (60 seconds, one use), or `?error=…`. No token goes in a URL <!-- if google server --> |
| `POST /api/auth/google/exchange` | public | `code`, `verifier` | `user`, tokens <!-- if google server --> |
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
| `GET /api/backup/info` | user | | `exists`, `size`, `lastModified` <!-- if sync --> |
| `POST /api/backup/upload-url` | user | | `url` for a `PUT` of the JSON, valid 10 minutes <!-- if sync --> |
| `POST /api/backup/promote` | user | | the upload becomes the backup; 413 and deleted when over 20 MB <!-- if sync --> |
| `GET /api/backup/download-url` | user | | `url`, `size`; `ok: false` when there is none <!-- if sync --> |
| `GET /api/content/version` | public | | `version`, `generatedAt` <!-- if sync --> |
| `GET /api/content/catalog` | public | | `version`, `generatedAt`, `items` <!-- if sync --> |
| `POST /api/content/sign` | user | `path` of the file on S3, under `content/` | `url` (1 hour), `size` <!-- if sync --> |
| `POST /api/content/reload` | admin | | `version`; rereads the catalog without a restart <!-- if sync --> |
| `POST /api/iap/validate` | user | iOS: `platform`, `transactionId`, `originalTransactionId`. Android: `platform`, `purchaseToken`, `productId` | `is_premium`, `user` <!-- if iap server --> |
| `GET /api/iap/status` | user | | `is_premium`, `premium_until` <!-- if iap server --> |
| `POST /api/iap/simulate` | user | `active` (boolean) | `is_premium`, `user`; refused in production <!-- if iap server --> |
| `POST /api/health/sync` | user | `events: { kind, occurredAt, durationMs?, payload? }[]` (up to 500) | `accepted`; only logs for now <!-- if sync --> |
| `GET /site/health` | public | | `message`; 503 when the database does not answer |
| `POST /mcp` | MCP token | a message of the Model Context Protocol | its answer, one message at a time <!-- if mcpServer server --> |
| `GET /health` | public | | `message`; 503 when the database does not answer <!-- if mcpServer server --> |

- A file belongs to the account it was sent to, and only its members
  read it. Without `AWS_*` and `S3_BUCKET` the file routes answer 503
  `filesNotConfigured`; the rest of the server runs.
- `core/iap-verify.ts` approves every purchase and refuses to run in <!-- if iap -->
  production: write it before selling. <!-- if iap -->
- Backups: 20 an hour per user, and 20 MB each. <!-- if sync -->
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
npm run lint && npm run build && npm test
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
(`/en/about`), and a route is written once: `localeMiddleware` removes
the prefix. A first visit goes to the language of the browser, and the
one picked in the menu stays in a cookie. Each page has one address:
`/about/` and `/EN/about` answer a 301 to it.

| A view has | What it is |
|---|---|
| `t()` | A text, in the current language |
| `hrefFor('/about')` | Another page, in the current language |
| `urlForLocale(locale)` | This page, in that language |
| `localeOptions`, `siteUrl`, `jsonLd(data)` | The languages of the menu, the public address, structured data |
| `appStoreUrl`, `playStoreUrl` | The store links, empty until set in `.env` |
| `title`, `description`, `noindex` | What a route passes to `res.render` |

**Add a page.** `views/pages/about.ejs`, including the header and
footer like `home.ejs`; its texts in every language; in `create-app.ts` the
route and its path in `PUBLIC_PATHS`, which feeds the sitemap. Link to
it with `hrefFor('/about')`. Every color comes with its `dark:` pair.

**Before going live.** `/privacy` and `/terms` ship with a starter
text, not legal advice: review `privacy` and `terms` in every language
and change `LEGAL_UPDATED_ON` in `create-app.ts`. `public/img/og.png`
is what a shared link shows: the name, the description and the color. A
1200×630 picture of the product does better; save yours over it. The
logo and the icons are in [Icon and logo](#icon-and-logo).

```bash
cd ui/site && npm run dev
npx tsc --noEmit && npm run lint && npm test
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
├── apps/mcp/tools/toolkit.ts        userTool, demandAccount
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
2. On account data, `demandAccount(caller, accountId, ...roles)` first. It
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
with the tool, how it ended and how long it took, never what was sent;
the line of its request, with the same `r=<id>`, says who. A batch of
messages is refused, and there are no subscriptions.

**AI apps in the browser.** ChatGPT and claude.ai only take OAuth,
which this server does not have yet, and cannot reach `127.0.0.1`. For
development, a tunnel lets them in as one person:

```bash
npm run mcp:tunnel -- --email=ana@example.com
```

It asks which way the first time: the tunnel of OpenAI (only ChatGPT,
no public address), a server of yours over ssh, or Pinggy to try it
now. With a public address there is a login: pick OAuth in the app and
type the code of the terminal.

| Flag | What it does |
|---|---|
| `--via`, `--url` | Answer the question |
| `--read-only` | Nobody can let the app change things |
| `--forget` | Disconnects every app of that person. A new password does not |
| `--help` | All of it |

It listens on the port after `MCP_PORT`, or on `MCP_TUNNEL_PORT`.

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
├── apps/mcp/tools/toolkit.ts
│                            all a tool imports besides packages
├── apps/mcp/resources/      one file each
├── apps/mcp/prompts/        one file each
├── apps/mcp/auth.ts,        a token or OAuth; the environment, with zod
│   config.ts
├── apps/mcp/runtime/        the SDK put to use: /mcp, /health and who
│                            gets in; the tunnel and its login
├── core/                    what every app of the server shares: the
│                            log, the .env, and what tools read from
├── console/                 the questions and the colors of the terminal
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

**Add a tool.** Three come as examples: `count-words.ts` is pure,
`find-notes.ts` reads through `core/`, `read-note.ts` also fails with a
`ToolError` and marks what it read with `untrusted()`.

1. Copy one of them in `apps/mcp/tools/`. In it: `name` (snake_case),
   `about` (for a model that never saw this server: what it does, when
   to use it, what comes back, what comes next), `input` and `output`
   as zod schemas, `changes` (`true` on a tool that writes) and `run`.
2. Its line in `tools` of `apps/mcp/registry.ts`.
3. Its test in `tests/mcp/`, where `e2e.test.ts` checks it as an MCP
   client sees it.

A tool gets what it needs as arguments of its factory
(`findNotes(notes)`). What two tools need is a file in `core/`, as
`core/notes.ts`, exported as a type from `toolkit.ts`. A resource is a file
in `apps/mcp/resources/` and a prompt one in `apps/mcp/prompts/`, each
with its line in the registry. Delete the three examples and `notes/`
when you have your own.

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
now. With a public address there is a login: pick OAuth in the app and
type the code of the terminal. The app only gets the tools that change
nothing, unless you check the box.

| Flag | What it does |
|---|---|
| `--read-only` | Takes the box away |
| `--forget` | Disconnects every app |
| `--help` | All of it |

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

**OAuth.** This server only checks tokens: point it at the
authorization server you already have (Auth0, Keycloak, WorkOS,
Entra…) with the two variables. It then accepts a JWT access token
signed by that issuer, with that `aud` and not expired, and answers
anything else with a 401 that names
`/.well-known/oauth-protected-resource`. The AI app does the rest with
the authorization server on its own.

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
src/config.ts             API address, version, ids in the stores
src/routes/               navigation, its types, navigation.ts
src/pages/                onboarding, auth, main
src/contexts/             Auth (login, tokens), Theme, Dialog
src/services/api.ts       every call to the API (fetch-api.ts)
src/services/db/          SQLite and its migrations
src/services/items.ts     the SQL of the `items` table
src/services/             backup, content, health, notifications
src/hooks/useQuery.ts     read from a service, read again after a write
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
./scripts/app/db.sh "SELECT 1"              # from the root: the simulator's
                                        # database; --path for a GUI
```

<!-- end -->
<!-- if fullApp -->

People use the app without an account; signing in adds the
backup. First time: Welcome, one question, and FirstAction, which saves
the first item with a suggestion made from the answer. Afterwards five
tabs (Home, Explore, Action, Library, Profile), with the login as a
modal opened from Profile.

**Add a screen.** `src/pages/main/Thing.tsx`, typed with
`NativeStackScreenProps<ParamList, 'Thing'>` and built from
`components/ui`; its params in `src/routes/types.ts`, its entry in
`src/routes/index.tsx`, its texts in every language.

**Add data.** A table in `src/services/db/migrations.ts`, listed in
`USER_TABLES` (the user's: erased on logout, saved in the backup) or
`SHARED_TABLES` (a cache that can be downloaded again). The id of a
user's table is a UUID, as in `items`: a restore adds the rows of the
cloud to the ones on the device, and numbers would clash. Then a file in
`src/services/` with the reads and writes, and calls to the API in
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
(`src/services/sign-in/pkce.ts`). The secret never enters the app, and no
token travels in a URL.

<!-- end -->
<!-- if fullApp iap -->

**Purchases.** Create the products in both stores with the ids in
`src/services/iap`, and wrap what is paid in `<PremiumGate>`.
Write `server/core/iap-verify.ts` before selling; to test without a <!-- if server -->
store, `POST /api/iap/simulate`. <!-- if server -->

<!-- end -->
<!-- if fullApp !iap -->

**Purchases are off**: nothing in the app is locked, and whoever signs
in has the backup. `umpordez add iap` brings the store, the
`PremiumGate` and the routes of the server.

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
`./scripts/app/prebuild.sh` and are yours from then on. A bare
`expo prebuild` recreates both and deletes what you wrote there; the
script never does, unless you pass `--recreate`. Expo decides the
version of every native package: `npx expo install <pkg>` to add one,
`npx expo install --check` to verify. A package whose native side Expo
Go lacks is loaded with `try/require`.

<!-- end -->
<!-- if fullApp -->

**Notifications** use our own Swift and Kotlin (`native/`), because a
tap on a cold start has to be kept before JavaScript is up: after the
first prebuild run `./scripts/app/install-native.sh`, which copies the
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

A folder for each subject in `scripts/`. `umpordez run` lists them and
runs one by its name, from any folder: `umpordez run db`. By hand it is
`./scripts/app/db.sh`, from the root. `--help` says what one takes.

| Script | What it does |
|---|---|
| `app/prebuild.sh` | `expo prebuild` that never deletes native code. Before any native build |
| `app/install-native.sh` | Copies `native/` into `ios/` and `android/`, prints the edits to make by hand <!-- if fullApp --> |
| `app/run-ios.sh` | The app on your iPhone in Release, without Xcode, from any folder with `umpordez run ios`: `--debug`, `--simulator`, `--device "Name"`, `--clean` |
| `app/bump-version.sh` | Moves the version in every file that holds it: `patch`, `minor`, `major` or `<version> <build>` |
| `app/db.sh` | The app's SQLite database on the booted simulator |
| `release/pre-release.mjs` | Prepares a version, all but the binary: number, changelog, release notes in every language, App Store texts <!-- if storeKit --> |
| `release/release-preflight.sh` | Read-only checks before a store build; `--quick` skips the slow ones <!-- if storeKit --> |
| `release/archive-ios.sh` | The iOS archive, opened in Xcode's Organizer; `--upload` sends it to App Store Connect <!-- if storeKit --> |
| `release/build-android.sh`, `release/release-android.sh` | The `.aab` (or `--apk --install`); build, submit to the internal track, release notes <!-- if storeKit --> |
| `release/submit-review.mjs` | `umpordez release mobile`: checks both stores, sends the version for review, tags it and publishes it on GitHub. `--dry`, `--ios`, `--android`, `--rollout <percent>`, `--no-github` <!-- if storeKit --> |
| `store/store-listing.mjs` | Sends the store pages: `--ios`, `--android`, `--dry`, `--check`; `--pull` writes what they have now <!-- if storeKit --> |
| `store/store-creatives.mjs` | The App Store header and search images: `--dry`, `--check`. `store-listing.mjs` and the pre-release call it <!-- if storeKit --> |
| `store/play-listing.mjs` | The Play listing through its API: `--dry`, `--check`, `--start` and `--notes <versionCode>` <!-- if storeKit --> |
| `store/check-store.mjs` | Limits, keywords, languages and files of the listings <!-- if storeKit --> |
| `shots/shots.sh` | Store screenshots in every language: [STORE.md](./STORE.md#screenshots) <!-- if storeKit --> |
| `deploy/setup.sh`, `deploy/deploy.sh` | The production server: [Production](#production) <!-- if deploy --> |
| `github-release.mjs` | `umpordez release github`: [Publish a version on GitHub](#publish-a-version-on-github) |

<!-- end -->
<!-- if deploy -->

## Production

You compile on your machine. The server compiles nothing: it pulls the
build and restarts. One Linux machine with Node is enough.
It also needs PostgreSQL, an SMTP account and an S3 bucket. <!-- if server -->

| Host | Serves | Unit |
|---|---|---|
| `{{DOMAIN}}` | `ui/site`, port {{PROD_SITE_PORT}} | `{{PROJECT_SLUG}}-site` <!-- if site --> |
| `app.{{DOMAIN}}` | the admin webapp, static files nginx reads from the builds | none <!-- if admin --> |
| `api.{{DOMAIN}}` | `server/apps/api`, port {{PROD_API_PORT}} | `{{PROJECT_SLUG}}-api` <!-- if server --> |
| `api-site.{{DOMAIN}}` | `server/apps/site-api`, port {{PROD_SITE_API_PORT}} | `{{PROJECT_SLUG}}-site-api` <!-- if server --> |
| `mcp.{{DOMAIN}}` | `server/apps/mcp`, port {{PROD_MCP_PORT}} | `{{PROJECT_SLUG}}-mcp` <!-- if mcpServer server --> |
| `mcp.{{DOMAIN}}` | `server/apps/mcp`, over HTTP, port {{PROD_MCP_PORT}} | `{{PROJECT_SLUG}}-mcp` <!-- if mcpServer !server --> |

On the server everything is under `/apps/{{PROJECT_SLUG}}`:

| Folder | What it is |
|---|---|
| `app/` | The clone of this repository. You clone it, `setup.sh` makes the rest |
| `builds/` | The builds repository: the compiled code and its `node_modules` |
| `log/` | One file per unit, rotated weekly or at 10 MB |
| `backup/` | What `setup.sh` replaced |

### The first deploy

Have this ready:

- A DNS record for every host in the table, and no other. One name
  that does not resolve fails the whole certificate.
- Ports 80 and 443 open from outside. On AWS that is the security
  group, and the records point at an Elastic IP.
- A private git repository for the builds, and on the server an SSH
  key that reads it.
- A PostgreSQL role and database: <!-- if server -->
  `sudo -u postgres createuser --pwprompt {{DB_USER}}`, then <!-- if server -->
  `sudo -u postgres createdb --owner {{DB_USER}} {{DB_NAME}}`. <!-- if server -->
- On a new server, a folder `/apps` that is yours:
  `sudo install -d -o $USER /apps`.

On your machine:

```bash
umpordez builds <git url>     # once: starts ../builds and saves the address
umpordez build                # compiles, numbers the build, tags and pushes
```

The build carries the production dependencies: `umpordez build`
installs them, for Linux, when a lockfile changed. The server never
runs `npm install`.

On the server:

<!-- end -->
<!-- if deploy server -->

```bash
git clone <this repository> /apps/{{PROJECT_SLUG}}/app
cd /apps/{{PROJECT_SLUG}}/app
./scripts/deploy/setup.sh
nano /apps/{{PROJECT_SLUG}}/builds/server/.env    # DB_*, EMAIL_*, AWS_*, S3_BUCKET
./scripts/deploy/deploy.sh
cd /apps/{{PROJECT_SLUG}}/builds/server
node console/index.js --task=seed-admin --email=<you>    # prints the password once
```

<!-- end -->
<!-- if deploy !server -->

```bash
git clone <this repository> /apps/{{PROJECT_SLUG}}/app
cd /apps/{{PROJECT_SLUG}}/app
./scripts/deploy/setup.sh
./scripts/deploy/deploy.sh
```

<!-- end -->
<!-- if deploy -->

`./scripts/deploy/setup.sh` prepares the server, in this order:

1. Installs git, nginx and certbot when one is missing (Ubuntu and
   Debian).
2. Stops when another project of the server has one of the ports, and
   prints the `umpordez set` with a free one. Nothing was changed yet.
3. Creates `log/` and `backup/` and clones `builds/`. It asks for the
   builds repository when the project has none saved.
4. Installs the systemd units and the log rotation. The services run
   as you, unless `server-user` says otherwise.
5. Puts a site on port 80 (`misc/nginx-http.conf`), checks DNS, asks
   certbot for one certificate with every host, and only then links
   `misc/nginx.conf`, the one with HTTPS.

Run it again whenever `misc/` changes. What is there stays, and a file
it replaces is first copied to `backup/`.

<!-- end -->
<!-- if deploy server -->

It also writes `builds/server/.env`, readable only by the user of the
services, with the production addresses, `TRUST_PROXY=1` and a new
`JWT_TOKEN_SECRET`. The rest is yours to fill in. No build touches a
`.env`: a new key of `.env.sample` is added on the server before the
deploy.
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

It also writes `builds/server/.env`, readable only by the user of the
service, with a new `{{ENV_PREFIX}}_MCP_TOKEN`. An AI app connects to
`https://mcp.{{DOMAIN}}/mcp` with `Authorization: Bearer <that token>`.
For OAuth, empty the token there and set
`{{ENV_PREFIX}}_MCP_OAUTH_ISSUER` and
`{{ENV_PREFIX}}_MCP_OAUTH_AUDIENCE=https://mcp.{{DOMAIN}}/mcp`.

<!-- end -->
<!-- if deploy site mobile -->

Once the app is published, `APP_STORE_ID` and `PLAY_STORE_ID` go in
`/apps/{{PROJECT_SLUG}}/builds/ui/site/.env`, then
`sudo systemctl restart {{PROJECT_SLUG}}-site`.

<!-- end -->
<!-- if deploy -->

`./scripts/deploy/deploy.sh` puts the latest build in production:

| Step | What happens |
|---|---|
| Pull | The build, with its `node_modules`. Nothing is installed here |
| Migrations | The ones of the database that did not run yet <!-- if server --> |
| Restart | Every unit |
| Check | Fetches every address, from the process and then through nginx. Anything that is not a 200 is an error, and it says where to look. `--local` skips the public half |
| Certificate | `cert.sh --check` |

### Every deploy after

```bash
umpordez build                                                            # your machine
cd /apps/{{PROJECT_SLUG}}/app && git pull && ./scripts/deploy/deploy.sh   # the server
```

The `git pull` is of this repository: it brings a new `misc/` and new
scripts. Run `setup.sh` first when `misc/systemd` changed.

### One piece alone

```bash
umpordez release <piece>               # your machine
cd /apps/{{PROJECT_SLUG}}/app && git pull && ./scripts/deploy/deploy.sh --only <piece>
```

`umpordez release <piece>` builds only that piece and pushes the
build. It never connects to the server: it prints the line to run
there, and warns when this repository has commits that are not pushed.

| Piece | What `deploy.sh --only` does with it |
|---|---|
| `api` | Runs the migrations, restarts the units of the two APIs, fetches `api.` and `api-site.{{DOMAIN}}` <!-- if server --> |
| `site` | Restarts the unit of the site, fetches `{{DOMAIN}}` <!-- if site --> |
| `admin` | Static files, with no unit to restart: fetches `app.{{DOMAIN}}` <!-- if admin --> |
| `mcp` | Restarts the unit of the MCP server, fetches `mcp.{{DOMAIN}}` <!-- if mcpServer --> |

The other processes keep running what they had. `umpordez release
server` builds every piece, for the plain `./scripts/deploy/deploy.sh`, and
`umpordez build --only <piece>` is the build alone.

### Go back to a build

```bash
./scripts/deploy/deploy.sh --build 12
```

It checks out the tag of build 12 and restarts every piece. It does
not go with `--only`: a build is the whole repository.

<!-- end -->
<!-- if deploy server -->

It runs no migration. Roll back first, while the newer build is still
checked out (`./knex.sh migrate:rollback` in the builds), or restore a
dump. Before a migration that deletes or rewrites data, make one:
`pg_dump {{DB_NAME}} | gzip > ~/{{DB_NAME}}-$(date +%F-%H%M).sql.gz`.

<!-- end -->
<!-- if deploy -->

### The certificate

One certificate from Let's Encrypt, for every host in the table.
`setup.sh` asks for it, and certbot renews it with a systemd timer.

| Command | What it does |
|---|---|
| `./scripts/deploy/cert.sh` | Asks for the certificate, when it is missing or a host is not in it |
| `./scripts/deploy/cert.sh --check` | Says what nginx serves for each host, when it ends and whether the timer is on. No sudo, and an error when something is wrong, so a cron can run it |
| `./scripts/deploy/cert.sh --renew-test` | Rehearses a renewal. Run it once, after the first `setup.sh` |

Nobody emails when a certificate is about to end, so every `deploy.sh`
ends with `cert.sh --check`. Have only one certbot on the server: the
one of Ubuntu, or the snap.

### nginx

The site is a link to `misc/nginx.conf` of the clone. Edit that file in
the repository, never in `/etc/nginx`: a `git pull` brings the new one,
and `deploy.sh` tests it and reloads.

When the new file does not pass `nginx -t`, the last one that passed
(`backup/{{DOMAIN}}.good`) takes its place, so the other sites of the
server keep reloading. When the clone moves, run `setup.sh` from the
new place.

TLS, the redirect to HTTPS and HSTS are done by nginx, which passes
every path to the apps. Its `Content-Security-Policy` allows scripts only from
files of the same host: an inline `<script>`, or one of another host,
does not run until the policy names it.

### The units

A unit in `misc/systemd/` works as it is. It carries the user, the
path of node, production mode, the port and the public address, and
those win over `.env`, which is for secrets. To change one, on your
machine, before a build:

| `umpordez set` | What it changes |
|---|---|
| `server-user <user>` | The user of the services, today `{{SERVER_USER}}` |
| `node-path <path>` | The node they run, today `{{NODE_PATH}}` |
| `prod-site-port <port>` | A port, for a server with other projects. Also `prod-api-port`, `prod-site-api-port` and `prod-mcp-port` |
| `builds-repo <git url>`, `builds-dir <path>` | Where the builds are |

A unit has a memory cap, so a leak restarts that process and never
takes the others down. It sees the disk read-only except `log/`: a
process that writes somewhere else needs a `ReadWritePaths=` line.

### When it does not come up

Logs: `tail -f /apps/{{PROJECT_SLUG}}/log/*.log`, and
`journalctl -u '{{PROJECT_SLUG}}-*'`.
To follow one request, `grep` the `r=<id>` of its line: the answer has <!-- if server -->
it too, in `X-Request-Id`. <!-- if server -->

| It says | What happened, and what to do |
|---|---|
| `nginx -t`: cannot load certificate | `nginx.conf` went in before the certificate. `sudo rm /etc/nginx/sites-enabled/{{DOMAIN}}`, `sudo nginx -t`, then `./scripts/deploy/setup.sh` |
| certbot fails for one name | No DNS record, or it points elsewhere (`getent hosts <name>`). Five failures in an hour lock the name out. By hand: `sudo certbot certonly --webroot -w /var/www/html --installer nginx --cert-name {{DOMAIN}} {{CERTBOT_NAMES}}` |
| `cert.sh --check`: ends in less than 10 days | The renewal is failing: `./scripts/deploy/cert.sh --renew-test` says why. If `sudo certbot certificates` shows a later date, nginx did not reload: `sudo systemctl reload nginx` |
| certbot times out | Port 80 is closed from outside: the security group on AWS, `sudo ufw status`, the panel of the provider |
| A unit ends with `status=217/USER` or `203/EXEC` | Its user or its path of node does not exist on this server: `./scripts/deploy/setup.sh`, or `umpordez set server-user` and `node-path` |
| The process answers and the public address does not | nginx points at another port, or the installed site is not `misc/nginx.conf`: `sudo nginx -T`, then `./scripts/deploy/setup.sh` |
| `umpordez build` did not push | `umpordez push builds` sends the same build again |
| The site runs and nginx answers 502 | It came up on the wrong port: the installed unit is an older copy. `systemctl show {{PROJECT_SLUG}}-site -p Environment`, then `setup.sh` and `deploy.sh` <!-- if site --> |
| An API unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/api.log` names the keys of `.env` that are missing or still the sample <!-- if server --> |
| `/api/status` answers 503 | The database does not answer: `DB_*` in `.env`, `systemctl status postgresql` <!-- if server --> |
| The MCP unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/mcp.log` says which variable is wrong: usually no token and no OAuth in `builds/server/.env` <!-- if mcpServer !server --> |
| The MCP unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/mcp.log`. It reads the same `builds/server/.env` as the API, so the reason is usually the same one <!-- if mcpServer server --> |
| An AI app gets a 401 from `mcp.{{DOMAIN}}` | Its token expired or was revoked, or the person changed the password: make another <!-- if mcpServer server --> |

<!-- end -->
<!-- if mobile -->

## Release the app

<!-- end -->
<!-- if storeKit -->

A version goes out in three commands, from any folder of the project.
Only `release mobile` sends it for review, and it asks first.

```bash
umpordez pre-release                # 1. or patch, minor, major
umpordez push                       # 2. the binaries: iOS, then Android
umpordez release mobile             # 3. for review, in both stores
```

1. `umpordez pre-release` prepares everything but the binaries. It
   bumps the version, moves `[Unreleased]` of
   [CHANGELOG.md](./CHANGELOG.md) under it and writes the release notes
   of both stores in every language, with the `claude` command when you
   have it or from `--notes <file>`. It shows them, runs the preflight
   and commits. Then it sends the texts to the App Store and, on Google
   Play, opens the version as a draft on the testing track and sends
   the texts and images of the page. `--dry` only shows it.
2. `umpordez push` sends the two binaries and stops at the first that
   fails. `push ios` runs `pod install`, builds the archive and sends
   it to App Store Connect, with no Xcode open and the account of
   Xcode → Settings → Accounts. `push android` builds the `.aab` and
   sends it to the internal track with its notes.
3. `umpordez release mobile` checks that everything is committed, that
   both stores have this version with its build, and that the notes
   there are the ones here. With one problem it sends nothing. Then it
   sends the version to review in the App Store, puts it in production
   on Google Play, tags the commit and publishes the version on GitHub,
   as in [Publish a version on GitHub](#publish-a-version-on-github).
   A second run skips what was sent.

| Flag of `release mobile` | What it does |
|---|---|
| `--dry` | Only checks |
| `--ios`, `--android` | One store alone |
| `--rollout 20` | On Google Play, for 20% of the people |
| `--no-github` | Keeps the tag on your machine |

The other commands:

| Command | What it does |
|---|---|
| `umpordez store-listing` | Sends only the store pages, for a page that changes with no new version |
| `umpordez archive` | The iOS archive, open in Xcode's Organizer, with nothing sent |
| `./scripts/app/bump-version.sh <version> <build>` | Bumps only the build, to replace one that was uploaded. A number a store has seen can never be used again |
| `./scripts/release/release-preflight.sh` | Runs only the checks of the preflight |

What the stores ask of you:

- The first release of a new app is uploaded by hand in the Play
  Console.
- `release mobile` enters the App Store with the Apple login of `eas`.
  An App Store Connect API key takes the login away: in `eas.json`, or
  in the `.env` of the app (`.env.sample` has the names).
- The age rating is answered in App Store Connect.
- On Google Play the page goes public when Google approves it. With
  Managed publishing on (Play Console → Publishing overview) it waits
  for your click, with the build.
- When GitHub cannot be reached the stores go on, and
  `umpordez release github` does it later.
- In Xcode by hand, open the `.xcworkspace`, never the `.xcodeproj`.
- Translated iOS permission texts (`locales/<code>.json`) go under the
  `"ios"` key of each file. At the top level the Android release build
  stops at `lintVitalRelease`.

The listings, the screenshots, what only the consoles do and the
checklist of a first release are in [STORE.md](./STORE.md).

<!-- end -->
<!-- if mobile !storeKit -->

`./scripts/app/bump-version.sh patch` updates the version everywhere it is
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

To change it, run `umpordez brand`: it asks what to change (the
style, the mark, the color, or your own logo file), draws everything
again and says what to do next. The flags skip the questions:

```bash
umpordez brand --style tile        # monogram, tile, wordmark or serif
umpordez brand --mark spark        # a drawing (--help lists them) or 3 letters
umpordez brand --color 0f766e      # the project's color, theme included
umpordez brand --logo ~/logo.svg   # your own logo: SVG or PNG, square, transparent around it
umpordez brand --logo none         # back to the drawn one
```

Your logo is saved as `brand/logo.svg` (or `.png`): commit it, every
file is made from it. The one that was there is kept next to it. An
image you replaced by hand stays and is listed; `--all` draws over it.

<!-- end -->
