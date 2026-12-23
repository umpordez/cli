# {{PROJECT_NAME}}

<!-- if templateSource -->

> This is the README every project made by `umpordez` starts with. The
> names in double braces are filled in when the project is created, and
> each project keeps only the parts about the pieces it has.

<!-- end -->

{{PROJECT_DESCRIPTION}}

How to run it, how it is built and how it ships, all in this file.
What comes next is in [ROADMAP.md](./ROADMAP.md), what shipped in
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

It is a development build, not an Expo Go app: run it again only after
adding a native package. On a connected iPhone: `./scripts/run-ios.sh`.

<!-- end -->

## What was created

Each app is an npm package of its own. They talk over HTTP and never
import each other.

| Folder | What it is |
|---|---|
| `server/` | Express + PostgreSQL: two APIs over one `core/`. Login, accounts with roles, uploads, emails <!-- if server --> |
| `ui/admin/` | React webapp: dashboard, users, accounts, members, profile <!-- if admin --> |
| `ui/site/` | Public site, rendered on the server, SEO ready <!-- if site --> |
| `mcp/` | MCP server: tools, a resource and a prompt for AI apps, over stdio and HTTP: [MCP server](#mcp-server) <!-- if mcpServer --> |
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

- **A third API** is a copy of `apps/site-api`.
- **A `Context` per request** holds the models and the language:
  `req.context.user.list()` in a route, `this.context.user` in a model.
- **Many accounts in one database.** A user belongs to accounts with a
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

A request goes: security headers and CORS, context, log, origin, body,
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

1. **Table.** `npm run migrate:make create-products`: raw SQL in
   `knex.schema.raw`, with `id`, `account_id` (foreign key and index),
   `utc_created_on`, `utc_updated_on`. Then `npm run migrate:latest`.
2. **Model.** `core/models/product.ts`, a class that extends
   `BaseModel`; copy `core/models/account.ts`, which has search and
   pages. Register it in `core/context.ts`.
3. **Texts.** Its error keys (`productNotFound`) under `errors` in
   every file of `i18n/locales/`.
4. **Route.** `apps/api/routes/product.ts`; copy `routes/account.ts`.
   A handler parses the body with zod, calls the model and answers
   `{ ok: true, … }`, wrapped in `buildHandler()`. `makeEndpoint` picks
   the middlewares. Call it in `routes/index.ts`, add its rows to the
   [API](#api) table and run `npm test`, which compares the two.

What is already there to use:

- **A public route that writes** gets a limit from
  `apps/shared/middlewares/rate-limit.ts`, by IP and by email. The
  counters are in memory, one set per process; `TRUST_PROXY` in `.env`
  says how many proxies are in front.
- **More than one write:** `req.context.knexTransaction(async () => …)`.
  If anything throws, nothing is saved.
- **Files:** `createS3Upload({ folder, extensions, maxFileSize })`
  as a middleware: `folder(req)` says whose file it is, and
  `extensions` maps each allowed type to its extension, so neither
  comes from the name the client sent. Save `file.key`; clients get
  `generateSignedUrl(key)`.
- **Emails:** a template in `emails/<name>.html`, `emails.<name>` with
  a `subject` in every language, then `sendEmail(to, '<name>', vars,
  locale)`.
- **Console tasks:** copy `console/tasks/example.ts` and register it in
  `console/index.ts`.
- **Configuration:** `.env` is read and checked once, at boot, by
  `core/config.ts`. In production a missing or sample
  `JWT_TOKEN_SECRET` (`.env.sample` has `change-me`), or a `DOMAIN`
  that is not a list of origins, stops the server with the reason. Add
  what your code needs to its schema and to `.env.sample`.
- **Logs** go through `core/redact.ts`: tokens in URLs and the values
  of keys like `password` come out as `[redacted]`.
- **Tests over HTTP:** `createApp()` (`apps/api/create-app.ts`) builds
  the app without listening, for supertest. They use the database of
  `.env`; `tests/helpers.ts` creates users and deletes them at the end.
  `createApp({ createContext })` swaps the Context, to make a model
  fail on purpose.

### API

Main API on port {{API_PORT}}, public API on {{SITE_API_PORT}}, one
file per section in `server/apps/*/routes/`. Every endpoint is in the
table below: `npm test` in `server/` fails when one is missing or left
over.

- **Access:** `public` needs no login, `user` is signed in, `member`
  belongs to `:accountId`, `manager` and `owner` are roles in it, and
  `admin` passes as owner anywhere.
- **Language:** send `Accept-Language`; messages and emails come in it.
- **Success** is `{ "ok": true, … }`. **Errors** carry a status, a
  stable `code` to use in code and a translated `message`: `{ "ok":
  false, "code": "emailInUse", "message": "…" }`. All the codes are
  `errors` in `server/i18n/locales/`. From a form, 400 comes with
  `fieldInvalid` and `errors: { field, message }[]`; 429 has a
  `Retry-After` header; 503 is the database not answering.
- **Lists** take `?page=1&limit=20&search=` (`limit` up to 100) and
  answer `rows`, `total`, `page`, `limit` and `totalPages`.
- **Bodies** are JSON up to 100 kB (`health/sync` takes 1 MB, after
  the login). A query, a parameter or a body that does not parse is a
  400: ids are UUIDs, a repeated `?search=` is refused.
- **Origin:** a request that is not a `GET` and carries an `Origin`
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
└── public/               static files; css/output.css is generated
```

The texts that only you can write start with `TODO:` and say what goes
there. The site logs the ones still left every time it starts.

The default language has no prefix (`/about`), the others use theirs
(`/en/about`). `localeMiddleware` removes the prefix, so a route is
written once. Each page has one address: `/about/`, `/EN/about` and
the default language with its prefix answer a 301 to it. Views
receive `t()`, `hrefFor('/about')` (another page, in the current
language), `urlForLocale(locale)` (this page in that language),
`localeOptions`, `siteUrl`, `jsonLd(data)` and the store links
(`appStoreUrl`, `playStoreUrl`, empty until set in `.env`). A route can
pass `title`, `description` and `noindex` to `res.render`.

**Add a page.** `views/pages/about.ejs`, including the header and
footer like `home.ejs`; its texts in every language; in `app.ts` the
route and its path in `PUBLIC_PATHS`, which feeds the sitemap. Link to
it with `hrefFor('/about')`.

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

`mcp/` is what AI apps (Claude, ChatGPT, Cursor…) can do with
{{PROJECT_NAME}}, over the [Model Context Protocol](https://modelcontextprotocol.io).
It runs on the official SDK (`@modelcontextprotocol/sdk`), with two
transports over one registry: stdio, for an app that runs the command
`{{PROJECT_SLUG}}-mcp`, and Streamable HTTP at `/mcp`.

```
mcp/
├── src/main.ts            the command: flags, .env, which transport
├── src/registry.ts        the name, the guide and every tool, resource
│                          and prompt, one line each
├── src/server.ts          builds the SDK's McpServer from the registry
├── src/http.ts            /mcp, /health, who gets in; node:http
├── src/auth.ts            the two ways in: a token, or OAuth
├── src/config.ts          the environment, parsed with zod
├── src/tool.ts            what a tool is
├── src/errors.ts          ToolError and the one line a model reads
├── src/untrusted.ts       marks a text that came from outside
├── src/logger.ts          stderr only, secrets redacted
├── src/services/          what tools read from: files, an API
├── src/tools/<name>/      tool.ts (schemas + handler) and tool.test.ts
├── src/tools/kit.ts       all a tool imports from outside its folder
├── src/resources/         one file each
├── src/prompts/           one file each
├── tests/                 an MCP client over stdio and HTTP, the HTTP
│                          rules, OAuth
└── notes/                 the example data of the example tools
```

```bash
cd mcp
npm run dev          # HTTP on 127.0.0.1:{{MCP_PORT}}, restarts on change
npm run build        # dist/, what the command runs
npm start            # stdio, as an AI app starts it
npm run start:http   # HTTP, built
npm run typecheck && npm run lint && npm test
```

**Add a tool.** Copy a folder of `src/tools/`: `count_words` is pure,
`find_notes` reads through a service, `read_note` also fails with a
`ToolError` and marks what it read with `untrusted()`. In `tool.ts`:
`name` (snake_case), `about` (for a model that never saw this server:
what it does, when to use it, what comes back, what comes next),
`input` and `output` as zod schemas, `run`, and `changes: true` on a
tool that writes. Then its line in `tools` of `src/registry.ts`, and
`tool.test.ts` next to it; `tests/e2e.test.ts` checks it as an MCP
client sees it. A tool gets what it needs as arguments of its factory
(`findNotes(notes)`), built once in `makeRegistry()`; what two tools
need is a service in `src/services/`, exported as a type from
`src/tools/kit.ts`. A resource is a file in `src/resources/` and a
prompt one in `src/prompts/`, each with its line in the registry. The
three examples and `notes/` are there to be deleted.

**Use it from an AI app.** `./install.sh` built it, and `npm link` in
`mcp/` gives the command. An app that runs a command (Claude Desktop,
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
path of `mcp/bin/{{PROJECT_SLUG}}-mcp.cjs`. Variables go in an `env`
object next to `command`, or in `mcp/.env`. An app that connects to an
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
| `{{ENV_PREFIX}}_MCP_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`, on stderr |

They are read from the environment, then from `mcp/.env`. A host that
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

**Publish it.** `mcp/` is a package of its own: `npm publish` in it
runs the checks and the build first (`prepublishOnly`) and ships
`bin/`, `dist/` and `notes/`. Then anyone uses it with
`{ "command": "npx", "args": ["-y", "{{PROJECT_SLUG}}-mcp"] }`.
To host it, see [Production](#production): `https://mcp.{{DOMAIN}}/mcp`. <!-- if deploy -->

<!-- end -->
<!-- if mcpApi -->

**The project's data.** `mcp/` never imports `server/`: a tool reaches
the data through the API, as the apps do. `src/services/api.ts` calls
the public API (`server/apps/site-api/`, at
`{{ENV_PREFIX}}_MCP_API_URL`, by default
`http://localhost:{{SITE_API_PORT}}`), and `api_status` is the example.
So a tool over a table is an endpoint there first, then
`api.get('/site/…')` parsed with zod here. What a person wrote in a row
comes back through `untrusted()`.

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
project color, which `umpordez set color <hex>` changes everywhere.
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
| `run-ios.sh` | Build and run on iOS without Xcode: `--simulator`, `--device "Name"`, `--clean` |
| `bump-version.sh` | Moves the version in every file that holds it: `patch`, `minor`, `major` or `<version> <build>` |
| `db.sh` | The app's SQLite database on the booted simulator |
| `brand.sh` | Draws the icons, the splash and the logo again: [Icon and logo](#icon-and-logo) |
| `release.sh` | The preflight, then the next step for each store. `--listing` sends texts and images, `--android` builds and submits <!-- if storeKit --> |
| `release-preflight.sh` | Read-only checks before a store build; `--quick` skips the slow ones <!-- if storeKit --> |
| `check-store.mjs` | Limits, keywords, languages and files of the listings <!-- if storeKit --> |
| `play-listing.mjs` | The Play listing through its API: `--dry`, `--check`, `--notes <versionCode>` <!-- if storeKit --> |
| `build-android.sh`, `release-android.sh` | The `.aab` (or `--apk --install`); build, submit to the internal track, release notes <!-- if storeKit --> |
| `shots.sh` and `shots/` | Store screenshots in every language: [STORE.md](./STORE.md#screenshots) <!-- if storeKit --> |
| `setup.sh`, `deploy.sh` | The production server: [Production](#production) <!-- if deploy --> |

<!-- end -->
<!-- if deploy -->

## Production

Compiled on your machine, pushed as a build, pulled and started on the
server. One Linux machine with Node, nginx and certbot is enough.
It also needs PostgreSQL, an SMTP account and an S3 bucket. <!-- if server -->

```bash
umpordez builds ../builds <git url>   # once: starts the builds repository
umpordez build . ../builds            # your machine: compile, number, tag, push
./scripts/setup.sh                    # the server, once and when misc/ changes
./scripts/deploy.sh                   # the server: pull, install, restart, check
./scripts/deploy.sh --build 12        # go back to build 12
```

| Host | Serves | Unit |
|---|---|---|
| `{{DOMAIN}}` | `ui/site`, port {{PROD_SITE_PORT}} | `{{PROJECT_SLUG}}-site` <!-- if site --> |
| `app.{{DOMAIN}}` | the admin webapp, static files nginx reads from the builds | none <!-- if admin --> |
| `api.{{DOMAIN}}` | `server/apps/api`, port {{PROD_API_PORT}} | `{{PROJECT_SLUG}}-api` <!-- if server --> |
| `api-site.{{DOMAIN}}` | `server/apps/site-api`, port {{PROD_SITE_API_PORT}} | `{{PROJECT_SLUG}}-site-api` <!-- if server --> |
| `mcp.{{DOMAIN}}` | `mcp`, over HTTP, port {{PROD_MCP_PORT}} | `{{PROJECT_SLUG}}-mcp` <!-- if mcpServer --> |

On the server everything is under `/apps/{{PROJECT_SLUG}}`: `builds/`
(the builds repository), `log/` (rotated weekly or at 10 MB) and
`backup/` (what `setup.sh` replaced). `misc/` holds what is installed:
`nginx-http.conf` (port 80 only), `nginx.conf` (the real site),
`systemd/` and `logrotate.conf`.

Three rules, each from a deploy that went wrong:

1. **The certificate comes before the file that names it.** nginx
   refuses a site whose certificate does not exist, and then no site
   of the server reloads. So `nginx-http.conf` goes in first, the
   certificate is asked with `certbot certonly`, and only then
   `nginx.conf`. `nginx -t` runs before any reload.
2. **A unit is valid as it is.** It has a real user and path of node
   (today `{{SERVER_USER}}` and `{{NODE_PATH}}`), so copying one by
   hand works. `setup.sh` writes the server's own only when they
   differ.
3. **What must be right for a service to come up is in its unit:**
   production mode, the port nginx points at and, for a site, its
   public address. They win over `.env`, which is for secrets.

Details of the project, changed on your machine before a build:
`umpordez set server-user <user>`, `node-path <path>`,
`builds-repo <git url>`, `prod-site-port <port>` (also `prod-api-port`,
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
git clone <this repository> ~/{{PROJECT_SLUG}} && cd ~/{{PROJECT_SLUG}}
./scripts/setup.sh
nano /apps/{{PROJECT_SLUG}}/builds/server/.env    # DB_*, EMAIL_*, AWS_*, S3_BUCKET
./scripts/deploy.sh
cd /apps/{{PROJECT_SLUG}}/builds/server
node console/index.js --task=seed-admin --email=<you>    # prints the password once
```

<!-- end -->
<!-- if deploy !server -->

```bash
git clone <this repository> ~/{{PROJECT_SLUG}} && cd ~/{{PROJECT_SLUG}}
./scripts/setup.sh
./scripts/deploy.sh
```

<!-- end -->
<!-- if deploy -->

`setup.sh` can run again: what is there stays. It checks DNS before
asking for the certificate and puts the previous nginx file back when
`nginx -t` fails.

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
<!-- if deploy mcpServer -->

It writes `builds/mcp/.env` (mode 600) with a new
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
in `~/{{PROJECT_SLUG}}` on the server (`setup.sh` first when `misc/`
changed). It installs dependencies only when a lockfile changed,
runs the migrations, <!-- if server -->
restarts the units and fetches every address, from the process and
through nginx. When one is not a 200 it ends with an error that says
where to look. `--local` skips the public half.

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
| certbot fails for one name | No DNS record, or it points elsewhere (`getent hosts <name>`). Five failures in an hour lock the name out. By hand: `sudo certbot certonly --nginx --cert-name {{DOMAIN}} {{CERTBOT_NAMES}}` |
| A unit ends with `status=217/USER` or `203/EXEC` | Its user or its path of node does not exist on this server: `./scripts/setup.sh`, or `umpordez set server-user` and `node-path` |
| The process answers and the public address does not | nginx points at another port, or the installed site is not `misc/nginx.conf`: `sudo nginx -T`, then `./scripts/setup.sh` |
| The site runs and nginx answers 502 | It came up on the wrong port: the installed unit is an older copy. `systemctl show {{PROJECT_SLUG}}-site -p Environment`, then `setup.sh` and `deploy.sh` <!-- if site --> |
| An API unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/api.log` names the keys of `.env` that are missing or still the sample <!-- if server --> |
| `/api/status` answers 503 | The database does not answer: `DB_*` in `.env`, `systemctl status postgresql` <!-- if server --> |
| The MCP unit restarts every 5 seconds | `/apps/{{PROJECT_SLUG}}/log/mcp.log` says which variable is wrong: usually no token and no OAuth in `builds/mcp/.env` <!-- if mcpServer --> |

Logs: `tail -f /apps/{{PROJECT_SLUG}}/log/*.log`, and
`journalctl -u '{{PROJECT_SLUG}}-*'`. The units assume a small server
shared with other sites, so each one has a memory cap
(`MemoryHigh`, `MemoryMax` and the V8 heap, in its file): a leak
restarts that process and never takes the others down. nginx does TLS,
the redirect to HTTPS and HSTS, and passes every path to the apps
(`/robots.txt` and `/sitemap.xml` are routes, not files).

A unit sees the disk read-only except `log/` (`ProtectSystem=strict`),
has no capability and no device, and its log files are readable only
by its user: a process that has to write somewhere else needs a
`ReadWritePaths=` line. nginx answers 404 to every dotfile, limits the
login routes per address and keeps addresses that carry a reset or
verify token out of its access log. Every page comes with a
`Content-Security-Policy` that allows scripts only from files of the
same host: an inline `<script>` or a script of another host does not
run until the policy names it.

<!-- end -->
<!-- if mobile -->

## Release the app

<!-- end -->
<!-- if storeKit -->

`./scripts/release.sh` runs the preflight, stops when a check fails,
and then says what is next for each store with the version's numbers:
run it before each build. Nothing is sent without a flag, and nothing
here sends a version for review. The order, as it works:

1. **Bump.** `./scripts/bump-version.sh patch|minor|major`, or
   `<version> <build>`. To replace a build that was uploaded, bump only
   the build: a version code Play has seen can never be used again.
2. **Texts.** Move `[Unreleased]` of [CHANGELOG.md](./CHANGELOG.md)
   under `## [<version>] - <date>`. Write What's New in
   `store.config.json` (`releaseNotes`, per locale) and the Play notes
   in `fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt`.
3. **Pods.** `cd mobile/{{PROJECT_SLUG}}/ios && pod install`, after a
   bump or a new native package.
4. **iOS build.** Open the `.xcworkspace` in Xcode, never the
   `.xcodeproj` (that one fails with "Expo.modulemap not found"):
   Product → Archive → Distribute App. Or `eas build --platform ios`.
5. **App Store listing.** `./scripts/release.sh --listing`. Answer the
   age rating in App Store Connect, attach the build, send for review.
6. **Android build.** `./scripts/release.sh --android`: the `.aab`,
   the internal track, the release notes. The first release of a new
   app is uploaded by hand in the Play Console.
7. **Play listing.** It went with `--listing`;
   `node scripts/play-listing.mjs --check` shows what Play has. Promote
   the internal release to production in the console.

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
`umpordez add store` brings the store listings as files, the
screenshots and the release scripts.

<!-- end -->

<!-- if brand -->

## Icon and logo

Drawn by `umpordez` from the name and the color, the same on any
machine:

- `mobile/{{PROJECT_SLUG}}/assets/`: the icon for iOS and both stores, the Android one in three layers (front, back and the one-color version for themed icons), the notification icon, the splash and a Play feature graphic. <!-- if mobile -->
- `ui/site/public/`: `favicon.svg` and `.ico`, `img/logo.svg` (the header), `img/og.png` and the icons `site.webmanifest` lists. <!-- if site -->
- `ui/admin/public/logo.svg`: the mark in the header and the tab. <!-- if admin -->

```bash
./scripts/brand.sh --style tile     # monogram, tile, wordmark or serif
./scripts/brand.sh --mark spark     # a glyph (--help lists them) or 3 letters
```

With a logo of your own, save it as `brand/logo.svg` (or `.png`,
square, transparent around it) and run the script with no flag: every
file is made from it. A file you replaced by hand is kept and listed;
`--all` draws over it.

<!-- end -->

## Make it yours

| I want to… | Go to |
|---|---|
| Add a table and its endpoints | [Add a feature](#add-a-feature) <!-- if server --> |
| Change the email texts | `server/i18n/locales/`, key `emails` <!-- if server --> |
| Configure email, S3 or logins | `server/.env` <!-- if server --> |
| Add an admin page | [Admin webapp](#admin-webapp) <!-- if admin --> |
| Change the site texts or add a page | [Site](#site) <!-- if site --> |
| Add an app screen | [Mobile app](#mobile-app) <!-- if mobile --> |
| Change the icon, the logo or their style | [Icon and logo](#icon-and-logo) <!-- if brand --> |
| Let an AI app do one more thing | [MCP server](#mcp-server): add a tool <!-- if mcpServer --> |
| Add a language | `umpordez add <code>`; `umpordez add` lists them <!-- if !mcpOnly --> |
| Change the domain, name, color… | `umpordez set <key> <value>`; `umpordez set` lists them |
| Add a piece: server, admin, site, mobile, store, mcp | `umpordez add <piece>` |
| Get the fixes of newer template versions | `umpordez update .`, which keeps the files you edited |
