# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Rules for coding agents, and for people. How the project works, how to
run it and how to add to it is in [README.md](./README.md): read the
section of the app you are changing first. `CLAUDE.md` only imports
this file.

## Two rules before any other

- **No comments in code.** Lint refuses them. What a line cannot say
  goes in a name or in the commit body.
<!-- if storeKit -->
- **Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `STORE.md`,
  `AGENTS.md` and `CLAUDE.md`.** Never create another, and never write
  documentation unless the owner asks: say it in the reply or in the
  commit.
<!-- end -->
<!-- if !storeKit -->
- **Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `AGENTS.md`
  and `CLAUDE.md`.** Never create another, and never write
  documentation unless the owner asks: say it in the reply or in the
  commit.
<!-- end -->

## Where things are

| Path | What it is |
|---|---|
<!-- if server -->
| `server/apps/api/` | API used by the app and the admin, port {{API_PORT}} |
| `server/apps/site-api/` | Public API, no login, port {{SITE_API_PORT}} |
| `server/core/` | Models, database, email, S3: all the business logic |
<!-- end -->
<!-- if admin -->
| `ui/admin/` | Admin webapp (React), port {{ADMIN_UI_PORT}} |
<!-- end -->
<!-- if site -->
| `ui/site/` | Public site (Express + EJS), port {{SITE_PORT}} |
<!-- end -->
<!-- if mcpServer -->
| `mcp/` | MCP server for AI apps: stdio, and HTTP on port {{MCP_PORT}} |
<!-- end -->
<!-- if mobile -->
| `mobile/{{PROJECT_SLUG}}/` | Mobile app (Expo) |
| `scripts/` | Build, run, icons, versions, database |
<!-- end -->
<!-- if deploy -->
| `misc/`, `scripts/setup.sh`, `scripts/deploy.sh` | Production: nginx, systemd, the two commands |
<!-- end -->

```bash
./install.sh     # dependencies and .env files
<!-- if server -->
./seed.sh        # create the database, migrate, seed the first admin
<!-- end -->
./dev.sh         # start everything
```

Before finishing a change, run in each package you touched:

| Package | Check |
|---|---|
<!-- if server -->
| `server/` | `npx tsc --noEmit && npm run lint && npm test` |
<!-- end -->
<!-- if admin -->
| `ui/admin/` | `npm run lint && npm run build` |
<!-- end -->
<!-- if site -->
| `ui/site/` | `npx tsc --noEmit && npm run lint` |
<!-- end -->
<!-- if mobile -->
| `mobile/{{PROJECT_SLUG}}/` | `npm run typecheck && npm run lint && npm test` |
<!-- end -->
<!-- if mcpServer -->
| `mcp/` | `npm run typecheck && npm run lint && npm test` |
<!-- end -->

## Style

- 4 spaces, semicolons, LF, single quotes, no trailing commas.
- 80 columns (100 in JSX). Break a long condition before the operator.
- Always braces on `if`, `else`, `for` and `while`.
- Less code. Reuse what exists before writing a helper; add an
  abstraction when there is a second use, not before.
- Strict TypeScript. No `any`: use `unknown` and narrow it. `interface`
  for objects, explicit return types on exported functions. No `!`
  after a value: `rows[0]` and `map.get(key)` may be `undefined`, so
  check, give a default or throw. An optional property that may be
  handed `undefined` says so (`name?: string | undefined`).
- What comes from outside has no type until it is parsed: a request,
  an answer of `fetch`, `JSON.parse`, a stored value go through a zod
  schema, never through `as`.
- A promise is awaited, returned, or marked `void` when nobody waits
  for it on purpose. `import type` for what is only a type. `===`.
- Never ignore an error: log it or do not catch it. An empty `catch`
  is a bug, and so is a `catch` that turns every error into the same
  quiet answer: name the error it expects and throw the rest.
<!-- if server -->
  In the server, log with `logger.error('{area} what failed', err)`.
<!-- end -->
<!-- if !server -->
  Log with `console.error('[area] what failed', err)`.
<!-- end -->
<!-- if !mcpOnly -->
- Code and logs in English. Everything a person reads goes through
  `t()` and exists in every file of `i18n/locales/`: {{LOCALE_LIST}}.
  A new text is one key, added to every language. To add a language:
  `umpordez add <code>`.
<!-- end -->
<!-- if mcpOnly -->
- Code, logs and what a model reads are in English.
<!-- end -->

| What | How | Example |
|---|---|---|
| Files | kebab-case | `fetch-api.ts`, `use-user.tsx` |
<!-- if mobile -->
| Screens and components in the mobile app | PascalCase | `Home.tsx` |
<!-- end -->
<!-- if server -->
| Migrations | timestamp first | `20260208000000_create-products.ts` |
| Database columns | snake_case | `utc_created_on` |
<!-- end -->
| Variables and functions | camelCase | `accountRole` |

## Structure

Five rules about where code lives. They are the direction for new code
and for code you are changing anyway: nothing is moved or renamed only
to fit them.

1. **One folder per feature.** Its screens or routes, the components
   and hooks only it uses, its service, its texts, its tests.
2. **Imports have borders, and lint keeps them.** A feature does not
   reach into another feature's folder; what two need moves to a
   shared place with a name. The borders are the
   `no-restricted-imports` entries of each `eslint.config`: a new
   border is a new entry there.
3. **The code says what it does.** A name, a smaller function or a
   type, never a comment.
4. **Packages never import each other, not even a type,** by a
   relative or an absolute path. They talk over HTTP, and each one
   declares the types of what it reads.
5. **A file's name carries its constraints.** When a file lives under
   rules the rest does not (must stay pure, runs elsewhere, is
   generated), its name or its folder says so.

Import with the alias, never `../../`: lint refuses two `../` in a row.
<!-- if mobile -->
In the mobile app `@/` is `src/`.
<!-- end -->
<!-- if admin -->
In the admin `@/` is `src/`.
<!-- end -->
<!-- if server -->
In the server: `#core/`, `#shared/`, `#api/`, `#root/`, `#tests/`,
ending in `.js` even for `.ts` files.
<!-- end -->
<!-- if site -->
The site has no alias, and no file deep enough to need one.
<!-- end -->
<!-- if mcpServer -->
The MCP server has no alias: a tool imports `../kit.js`.
<!-- end -->

| Package | A feature is | Lint refuses |
|---|---|---|
<!-- if mobile -->
| `mobile/{{PROJECT_SLUG}}/` | `src/pages/<feature>/`: its screens, components, hooks and tests. Its data is `src/services/<feature>.ts` | another package; `../../`; a screen imported by shared code; another feature's folder |
<!-- end -->
<!-- if server -->
| `server/` | `apps/api/routes/<name>.ts`, `core/models/<name>.ts` and its test, with the same name | another package; `../../`; `apps/` imported by `core/`, `i18n/`, `emails/` or `migrations/`; one API imported by the other; `knex` in `apps/` |
<!-- end -->
<!-- if admin -->
| `ui/admin/` | `src/pages/<layout>/<feature>.tsx` and `src/hooks/queries/use-<feature>.ts` | another package; `../../`; `@/pages/…` anywhere but `src/router.tsx`; another folder of `src/pages/` |
<!-- end -->
<!-- if site -->
| `ui/site/` | a view in `views/pages/`, its route in `app.ts`, its texts under one key | another package; `../../` |
<!-- end -->
<!-- if mcpServer -->
| `mcp/` | `src/tools/<name>/`: `tool.ts` and its test. Its data is `src/services/<name>.ts` | another package; `../../`; another tool's folder; the registry, the configuration or `main.ts` imported by a tool, a service, a resource or a prompt; this server imported by `server.ts`, `http.ts` or `tool.ts` |
<!-- end -->

| Name or folder | What it tells |
|---|---|
| `*.test.ts` | runs in `node:test`, never ships; no other file imports it |
<!-- if !mcpOnly -->
| `i18n/locales/<code>.ts` | texts only; the default language defines the keys |
<!-- end -->
<!-- if mcpServer -->
| `mcp/src/tools/kit.ts` | all a tool may import from outside its folder |
<!-- end -->
<!-- if mobile -->
| `components/ui/` in the mobile app | the UI kit: knows no feature and no data |
<!-- end -->
<!-- if admin -->
| `components/ui/` in the admin | shadcn/ui as it came: not restyled, not linted for format |
<!-- end -->
<!-- if server -->
| `migrations/` | ran somewhere already: never edited, only added |
| `core/models/` | the only place with SQL |
<!-- end -->
<!-- if server -->

## Server

- **Routes are thin:** parse the body with zod, call a model, answer
  `{ ok: true, … }`. No `knex` in a route: write a model method.
- **Wrap handlers with `buildHandler()`.** No try/catch to format
  errors: throw, and the error handler does the rest.
- **Throw errors by key:** `throw new NotFoundError('userNotFound')`.
  The key lives in `errors` in every `i18n/locales/*.ts`, and
  TypeScript rejects unknown ones. Same for zod:
  `z.string('nameRequired' satisfies ErrorKey)`. Other texts use
  `req.context.t()`, or `this.context.t()` in a model.
- **Filter by `account_id`** in every query on account data, and check
  the role, not only the access: `demandAccountAccess` lets any member
  in, writes usually need `demandAccountRole('owner', 'manager')`.
- **Migrations are raw SQL** and never edited after they ran
  elsewhere. Every table has `id` (UUID), `utc_created_on` and
  `utc_updated_on`; account data has `account_id` with a foreign key
  and an index. Values are parameters, never glued into the SQL.
- **A new endpoint is a row in the API table of `README.md`**;
  `npm test` checks. A public route that writes gets a rate limit.
- **Data from outside goes through zod** before use.
- **Never log a token, a password or a request body.** URLs go through
  `redactUrl()`.
- **A new variable in `.env`** goes in `.env.sample`, and in the schema
  of `core/config.ts` when the server cannot run without it.
- **Security:** passwords with bcrypt, logins in httpOnly cookies and
  never in `localStorage`. S3 files are private: save the key, send a
  signed URL. An upload has a list of allowed types and a maximum
  size.
- **`app.ts` only listens.** The app is built in `create-app.ts`.
<!-- end -->
<!-- if admin -->

## Admin webapp

- **`fetchApi()` for every request.** It throws an `ApiError` with a
  translated `message`, a `status` and a `code` to branch on. Do not
  check `res.ok`. Failed mutations already show a toast: handle only
  `onSuccess`.
- **Server data lives in TanStack Query**, not in `useState`. After a
  write: `invalidate(queryKeys.things.all)`.
- **Every read has three faces:** loading (`Skeleton`), failed
  (`ErrorState`) and empty (`EmptyState`).
- **It has to work on a phone** (360 px wide): columns that do not fit
  get `hidden sm:table-cell`.
- **No fixed text in JSX**, placeholders and `title` included. A
  button with only an icon has an `aria-label`; help for a field goes
  in `hint`.
- **Send people to `loginUrl()`**, not `'/login'`. Never
  `window.confirm`: `useConfirm()`.
- **Hiding a button is not security.** The API checks the role too.
- **Only `router.tsx` imports a page.** The API's types are declared in
  `lib/types.ts`.
<!-- end -->
<!-- if site -->

## Site

- No fixed text in a template: always `t()`. Never write `/en` by
  hand, in a route or a link: `hrefFor()`.
- Every page keeps the skip link and `<main id="main">`, one `<h1>`,
  `aria-hidden="true"` on decorative SVGs, and menus as `<details>`.
  On a dark background use `text-primary-bright`, and
  `text-on-primary` over `bg-primary`. Animations go behind
  `motion-safe:`.
- A new page is also a path in `PUBLIC_PATHS`, which feeds the sitemap.
- `SITE_URL` in production comes from the systemd unit, and what the
  unit sets wins over `.env`.
<!-- end -->
<!-- if mcpServer -->

## MCP server

- **It is the official SDK, used as little as possible.** `server.ts`
  turns the registry into an `McpServer`, `http.ts` gives each request
  one over the SDK's Streamable HTTP transport. Nothing of the protocol
  is written here: a new need is first looked for in the SDK.
- **What an AI app reads is English**, whatever the languages of the
  project: `about`, the errors and the guide are written for a model.
- **A tool answers with what its `output` schema says, and only
  that:** the result is parsed with it, so a field that is not
  declared never leaves. Clients get it as `structuredContent` and as
  text.
- **A failure is `throw new ToolError(code, message, next)`:** the
  model reads `code: message. next` and tries another way. Any other
  error is logged whole and answered as `internal`, with no message
  and no stack.
- **What comes from outside** (a file, a page, an API, a row a person
  wrote) is returned through `untrusted(source, text)`, and never
  placed in `about` or in the guide.
- **No tool deletes, and none returns a token, a password or a key.**
  A tool that changes something says so with `changes: true`.
- **stdout is the protocol on stdio:** write with the logger, never
  `console.log`.
- **HTTP stays closed by default.** A new variable is a key of
  `src/config.ts`, parsed with zod, with a row in the README table and
  a line in `.env.sample`. Never an authorization server here: OAuth
  only checks the tokens of one.
<!-- end -->
<!-- if mobile -->

## Mobile app

- **Expo decides the native versions:** `npx expo install <pkg>`, never
  a manual bump. Never a bare `expo prebuild` or `--clean`: it deletes
  the native code. Use `./scripts/prebuild.sh`.
- **Screens never open the database.** Services do, and they bind
  values with `?`. Migrations run by position: never edit, reorder or
  remove one that already ran.
- **Every text goes through `t()`, every color comes from
  `useTheme()`.** No color literal in `pages/` or `components/`: a
  one-off alpha is `tint(colors.primary, 0.4)`. Screens are built from
  `components/ui`; add a component there only once two screens need
  it.
- **Contrast is tested** (`src/theme/colors.test.ts`, WCAG 2.2). When
  it fails, change lightness or saturation, never the hue. Ink on a
  solid `primary` fill is `onPrimary`; on the gradient it is `onHero`.
  Inputs are outlined with `borderStrong`; `border` is for dividers.
- **A confirmation is `useDialog()`**, never `Alert.alert`, and its
  buttons are verbs. What can be undone is not asked: do it, then
  `showUndo()`. A store rating is asked only by `noteHappyMoment()`.
  An animation that moves checks `useReduceMotion()`.
- **A new feature is a screen in the stack**, opened from an existing
  tab. It gets a tab only when people open it every session. Whatever
  the person creates can be deleted where it is listed.
- **Code under test stays pure:** no React or Expo imports. A
  migration with a rule worth keeping gets a case in
  `services/db/migrations.test.ts`.
<!-- end -->
<!-- if fullApp -->
- **Never require a login to enter the app.** Wrap only the premium
  part in `<PremiumGate>`.
- **Writes to the user's tables start with `demandSigned()`**, which
  stops them during a logout. One refresh at a time: refresh tokens
  work once, so keep the shared promise in `AuthContext`.
<!-- end -->
<!-- if storeKit -->
- **Keep the `testID`s** of tabs (`tab-<route>`), the language and
  theme pickers and onboarding: the store screenshot flow finds the
  screens by them.
- **The store listings are files of the app** (`store.config.json`,
  `fastlane/metadata/android/`): a change to what the app does is a
  change to them, and to `STORE.md`. The version moves only with
  `scripts/bump-version.sh`.
<!-- end -->
<!-- if deploy -->

## Production

`misc/`, `scripts/setup.sh` and `scripts/deploy.sh` follow the three
rules in the Production section of `README.md`: the certificate before
the file that names it, a unit valid as it is, production values in
the unit and secrets in `.env`. Anything that changes how the project
runs in production (env keys, ports, hosts, services) changes them
together.
<!-- end -->

## Commits and releases

The first line is short and lowercase: the area, a colon, what changed.
Then a blank line, and a body in plain sentences that tells it well:
what was wrong or wanted, what changed, what was left out. The story
goes in the body, never in a longer first line.

```
login: the code expires in ten minutes

It was valid for a day, so a code read over a shoulder still worked
that night. It now expires ten minutes after it is sent, and asking
for a new one cancels the old. Codes already sent keep their day.
```

Every change a person would notice is a line under `[Unreleased]` in
`CHANGELOG.md`.

## Template updates

This project was generated by `umpordez`. `.umpordez/manifest.json`
remembers how; don't edit it by hand: `umpordez set` changes it.

```bash
umpordez update .        # get template fixes; asks about edited files
umpordez add <piece>     # server | admin | site | mobile | store | mcp | language
umpordez set <key> <v>   # domain | name | color | bundle-id | languages…
```

Need a piece that isn't here? Use `umpordez add` instead of writing it
from scratch.
