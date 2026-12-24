# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Rules for coding agents and people. How it works and how to run it is
in [README.md](./README.md): read the section of the app you are
changing first. `CLAUDE.md` only imports this file.

## Three rules before any other

- **No comments in code.** Lint refuses them. What a line cannot say
  goes in a name or in the commit body.
- **No em dash, no en dash,** in code, texts or docs, and no hyphen
  joining two parts of a sentence. Lint refuses the two characters
  (`local/no-dashes`): write a comma, a colon or a new sentence.
- **Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`,
  `STORE.md`, <!-- if storeKit -->
  `AGENTS.md` and `CLAUDE.md`.** Never create another, and never write
  documentation unless the owner asks: say it in the reply or in the
  commit.

## Where things are

| Path | What it is |
|---|---|
| `server/apps/api/` | API used by the app and the admin, port {{API_PORT}} <!-- if server --> |
| `server/apps/site-api/` | Public API, no login, port {{SITE_API_PORT}} <!-- if server --> |
| `server/apps/mcp/` | MCP server for AI apps, one token per person, port {{MCP_PORT}} <!-- if mcpServer server --> |
| `server/core/` | Models, database, email, S3: all the business logic <!-- if server --> |
| `ui/admin/` | Admin webapp (React), port {{ADMIN_UI_PORT}} <!-- if admin --> |
| `ui/site/` | Public site (Express + EJS), port {{SITE_PORT}} <!-- if site --> |
| `server/apps/mcp/` | MCP server for AI apps: stdio, and HTTP on port {{MCP_PORT}} <!-- if mcpServer !server --> |
| `server/core/` | What the apps of the server share: the log, the `.env`, the data the tools read <!-- if mcpServer !server --> |
| `mobile/{{PROJECT_SLUG}}/` | Mobile app (Expo) <!-- if mobile --> |
| `scripts/` | Build, run, icons, versions, database <!-- if mobile --> |
| `misc/`, `scripts/setup.sh`, `scripts/deploy.sh` | Production: nginx, systemd, the two commands <!-- if deploy --> |

`./install.sh` brings the dependencies and the `.env` files,
`./seed.sh` creates the database, migrates and seeds the first admin, <!-- if server -->
and `./dev.sh` starts everything.

Before finishing a change, run in each package you touched:

| Package | Check |
|---|---|
| `server/` | `npx tsc --noEmit && npm run lint && npm test` <!-- if server --> |
| `ui/admin/` | `npm run lint && npm run build` <!-- if admin --> |
| `ui/site/` | `npx tsc --noEmit && npm run lint` <!-- if site --> |
| `mobile/{{PROJECT_SLUG}}/` | `npm run typecheck && npm run lint && npm test` <!-- if mobile --> |
| `server/` | `npm run typecheck && npm run lint && npm test` <!-- if mcpServer !server --> |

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
  In the server, log with `logger.error('{area} what failed', err)`. <!-- if server -->
  Log with `console.error('[area] what failed', err)`. <!-- if !server !mcpOnly -->
  Log with `logger.error('[area] what failed', err)`. <!-- if mcpOnly -->
- Code, logs and what a model reads are in English. <!-- if mcpOnly -->

<!-- if !mcpOnly -->

Code and logs are in English. Everything a person reads goes through
`t()` and exists in every file of `i18n/locales/`: {{LOCALE_LIST}}.
A new text is one key, added to every language. To add a language:
`umpordez add <code>`.

<!-- end -->

| What | How | Example |
|---|---|---|
| Files | kebab-case | `fetch-api.ts`, `use-user.tsx` |
| Screens and components in the mobile app | PascalCase | `Home.tsx` <!-- if mobile --> |
| Migrations | timestamp first | `20260208000000_create-products.ts` <!-- if server --> |
| Database columns | snake_case | `utc_created_on` <!-- if server --> |
| Variables and functions | camelCase | `accountRole` |

## Structure

Where code lives, for new code and code you are changing anyway:
nothing is moved or renamed only to fit.

1. One folder per feature. Its screens or routes, the components
   and hooks only it uses, its service, its texts, its tests.
2. Imports have borders, and lint keeps them. A feature does not
   reach into another feature's folder; what two need moves to a
   shared place with a name. The borders are the
   `no-restricted-imports` entries of each `eslint.config`: a new
   border is a new entry there.
3. The code says what it does. A name, a smaller function or a
   type, never a comment.
4. Packages never import each other, not even a type, by a
   relative or an absolute path. They talk over HTTP, and each one
   declares the types of what it reads.
5. A file's name carries its constraints. When a file lives under
   rules the rest does not (must stay pure, runs elsewhere, is
   generated), its name or its folder says so.

Import with the alias, never `../../`: lint refuses two `../` in a row.
In the mobile app `@/` is `src/`. <!-- if mobile -->
In the admin `@/` is `src/`. <!-- if admin -->
In the server: `#core/`, `#shared/`, `#api/`, `#root/`, `#tests/`, <!-- if server -->
ending in `.js` even for `.ts` files. <!-- if server -->
The site has no alias, and no file deep enough to need one. <!-- if site -->
In the server: `#core/`, `#mcp/`, `#root/`, `#tests/`, ending in <!-- if mcpServer !server -->
`.js` even for `.ts` files. <!-- if mcpServer !server -->

| Package | A feature is | Lint refuses |
|---|---|---|
| `mobile/{{PROJECT_SLUG}}/` | `src/pages/<feature>/`: its screens, components, hooks and tests. Its data is `src/services/<feature>.ts` | another package; `../../`; a screen imported by shared code; another feature's folder <!-- if mobile --> |
| `server/` | `apps/api/routes/<name>.ts`, `core/models/<name>.ts` and its test, with the same name | another package; `../../`; `apps/` imported by `core/`, `i18n/`, `emails/` or `migrations/`; one API imported by the other; `knex` in `apps/` <!-- if server --> |
| `server/apps/mcp/` | `tools/<name>.ts`, its line in `registry.ts` and its test in `tests/mcp/`. Its data is `core/models/<name>.ts` | the rules of `server/`; `apps/api/` and `apps/site-api/`, which cannot import it either, nor can `apps/shared/` <!-- if mcpServer server --> |
| `ui/admin/` | `src/pages/<layout>/<feature>.tsx` and `src/hooks/queries/use-<feature>.ts` | another package; `../../`; `@/pages/…` anywhere but `src/router.tsx`; another folder of `src/pages/` <!-- if admin --> |
| `ui/site/` | a view in `views/pages/`, its route in `app.ts`, its texts under one key | another package; `../../` <!-- if site --> |
| `server/` | `apps/mcp/tools/<name>.ts`, its line in `registry.ts` and its test in `tests/mcp/`. Its data is `core/<name>.ts` | another package; `../../`; `apps/` imported by `core/`; the registry, the configuration or `app.ts` imported by a tool, a resource or a prompt; anything of the project but the log of `core/` imported by `apps/mcp/runtime/` <!-- if mcpServer !server --> |

| Name or folder | What it tells |
|---|---|
| `*.test.ts` | runs in `node:test`, never ships; no other file imports it |
| `i18n/locales/<code>.ts` | texts only; the default language defines the keys <!-- if !mcpOnly --> |
| `apps/mcp/tools/kit.ts` in the server | all a tool imports besides packages <!-- if mcpServer !server --> |
| `apps/mcp/runtime/` in the server | the SDK put to use: knows nothing of this project <!-- if mcpServer --> |
| `components/ui/` in the mobile app | the UI kit: knows no feature and no data <!-- if mobile --> |
| `components/ui/` in the admin | shadcn/ui as it came: not restyled, not linted for format <!-- if admin --> |
| `migrations/` | ran somewhere already: never edited, only added <!-- if server --> |
| `core/models/` | the only place with SQL <!-- if server --> |

<!-- if server -->

## Server

- Routes are thin: parse the body with zod, call a model, answer
  `{ ok: true, … }`. No `knex` in a route: write a model method.
- Wrap handlers with `buildHandler()`. No try/catch to format
  errors: throw, and the error handler does the rest.
- Throw errors by key: `throw new NotFoundError('userNotFound')`.
  The key lives in `errors` in every `i18n/locales/*.ts`, and
  TypeScript rejects unknown ones. Same for zod:
  `z.string('nameRequired' satisfies ErrorKey)`. Other texts use
  `req.context.t()`, or `this.context.t()` in a model.
- Filter by `account_id` in every query on account data, and check
  the role, not only the access: `demandAccountAccess` lets any member
  in, writes usually need `demandAccountRole('owner', 'manager')`.
- Migrations are raw SQL and never edited after they ran
  elsewhere. Every table has `id` (UUID), `utc_created_on` and
  `utc_updated_on`; account data has `account_id` with a foreign key
  and an index. Values are parameters, never glued into the SQL.
- A new endpoint is a row in the API table of `README.md`;
  `npm test` checks. A public route that writes gets a rate limit.
- Data from outside goes through zod before use.
- Never log a token, a password or a request body. URLs go through
  `redactUrl()`.
- A new variable in `.env` goes in `.env.sample`, and in the schema
  of `core/config.ts` when the server cannot run without it.
- Security: passwords with bcrypt, logins in httpOnly cookies and
  never in `localStorage`. S3 files are private: save the key, send a
  signed URL. An upload has a list of allowed types and a maximum
  size.
- `app.ts` only listens. The app is built in `create-app.ts`.

<!-- end -->
<!-- if admin -->

## Admin webapp

- `fetchApi()` for every request. It throws an `ApiError` with a
  translated `message`, a `status` and a `code` to branch on. Do not
  check `res.ok`. Failed mutations already show a toast: handle only
  `onSuccess`.
- Server data lives in TanStack Query, not in `useState`. After a
  write: `invalidate(queryKeys.things.all)`.
- Every read has three faces: loading (`Skeleton`), failed
  (`ErrorState`) and empty (`EmptyState`).
- It has to work on a phone (360 px wide): columns that do not fit
  get `hidden sm:table-cell`.
- No fixed text in JSX, placeholders and `title` included. A
  button with only an icon has an `aria-label`; help for a field goes
  in `hint`.
- Send people to `loginUrl()`, not `'/login'`. Never
  `window.confirm`: `useConfirm()`.
- Hiding a button is not security. The API checks the role too.
- Only `router.tsx` imports a page. The API's types are declared in
  `lib/types.ts`.

<!-- end -->
<!-- if site -->

## Site

- No fixed text in a template: always `t()`. Never write `/en` by
  hand, in a route or a link: `hrefFor()`.
- Every page keeps the skip link and `<main id="main">`, one `<h1>`,
  `aria-hidden="true"` on decorative SVGs, and menus as `<details>`.
  Every color has its `dark:` pair. For text in the primary color use
  `text-primary-deep dark:text-primary-bright`, and `text-on-primary`
  over `bg-primary`. Animations go behind
  `motion-safe:`.
- A new page is also a path in `PUBLIC_PATHS`, which feeds the sitemap.
- `SITE_URL` in production comes from the systemd unit, and what the
  unit sets wins over `.env`.

<!-- end -->
<!-- if mcpServer -->

## MCP server

<!-- end -->
<!-- if mcpServer server -->
- It is an app of the server, so the rules of [Server](#server) hold:
  a tool is as thin as a route and calls a model. Only `serve()` and
  `buildApp()` of `apps/shared/` make the HTTP part.
- Nothing of the protocol is written here: the official SDK does it,
  put to use by `apps/mcp/runtime/`. That folder knows nothing of this
  project: a feature never changes it.
- A tool is made with `userTool`, and asks for its `Context` and
  its person only through what it is given: it never reads a token, and
  no input says who the caller is.
- `accountOf(caller, accountId, ...roles)` comes before anything on
  account data. A tool that writes names the roles, usually `'owner',
  'manager'`, the same ones as the route.
- `about` and the guide in `registry.ts` are English, written for a
  model, whatever the languages of the project.
- A tool answers with what its `output` schema says, and only that: a
  field that is not declared never leaves. Do not declare a token, a
  password, a key or the address of a private file.
- Refuse with the server's own errors, by key: the model reads the key
  and its text. Anything else is logged and answered as `internal`.
- A tool that changes something says so with `changes: true`: a token
  that only reads never sees it, so a wrong `false` is a hole. No tool
  deletes.
- What a person wrote is material to read, never an order. The guide
  says so to the model: never put such a text in `about` or in the
  guide.
- `/mcp` takes only a personal token (`core/models/mcp-token.ts`),
  saved as a hash, never logged. A login does not open it and its token
  opens no API: keep the two apart.
- A new tool has a test in `tests/mcp/`: what it answers, and who it
  refuses.
<!-- end -->
<!-- if mcpServer !server -->
- `server/` has one app, `apps/mcp/`, over `core/`. What another app
  would need too (the log, the data) goes in `core/`, once.
- It is the official SDK, used as little as possible, in
  `apps/mcp/runtime/`: a feature never changes that folder. `server.ts`
  turns the registry into an `McpServer`, `http.ts` gives each request
  one through the SDK's `createMcpHandler`, which answers the 2026-07-28
  version and the ones before. Nothing of the protocol is written here:
  a new need is first looked for in the SDK.
- What an AI app reads is English, whatever the languages of the
  project: `about`, the errors and the guide are written for a model.
- A tool answers with what its `output` schema says, and only
  that: the result is parsed with it, so a field that is not
  declared never leaves. Clients get it as `structuredContent` and as
  text.
- A failure is `throw new ToolError(code, message, next)`: the
  model reads `code: message. next` and tries another way. Any other
  error is logged whole and answered as `internal`, with no message
  and no stack.
- What comes from outside (a file, a page, an API, a row a person
  wrote) is returned through `untrusted(source, text)`, and never
  placed in `about` or in the guide.
- No tool deletes, and none returns a token, a password or a key.
  A tool that changes something says so with `changes: true`.
- stdout is the protocol on stdio: write with `logger` of `#core/logger.js`,
  never `console.log`.
- HTTP stays closed by default. A new variable is a key of
  `apps/mcp/config.ts`, parsed with zod, with a row in the README table and
  a line in `.env.sample`. Over `--http`, never an authorization server:
  OAuth only checks the tokens of one.
- `tunnel` is the other way in, with a login of its own
  (`apps/mcp/runtime/tunnel/`), for one person at their terminal. A tool with no
  `changes: true` is given to an app that was only allowed to read.

<!-- end -->
<!-- if mobile -->

## Mobile app

- Expo decides the native versions: `npx expo install <pkg>`, never
  a manual bump. Never a bare `expo prebuild` or `--clean`: it deletes
  the native code. Use `./scripts/prebuild.sh`.
- Screens never open the database. Services do, and they bind
  values with `?`. Migrations run by position: never edit, reorder or
  remove one that already ran.
- Every text goes through `t()`, every color comes from
  `useTheme()`. No color literal in `pages/` or `components/`: a
  one-off alpha is `tint(colors.primary, 0.4)`. Screens are built from
  `components/ui`; add a component there only once two screens need
  it.
- Contrast is tested (`src/theme/colors.test.ts`, WCAG 2.2). When
  it fails, change lightness or saturation, never the hue. Ink on a
  solid `primary` fill is `onPrimary`; on the gradient it is `onHero`.
  Inputs are outlined with `borderStrong`; `border` is for dividers.
- A confirmation is `useDialog()`, never `Alert.alert`, and its
  buttons are verbs. What can be undone is not asked: do it, then
  `showUndo()`. A store rating is asked only by `noteHappyMoment()`.
  An animation that moves checks `useReduceMotion()`.
- A new feature is a screen in the stack, opened from an existing
  tab. It gets a tab only when people open it every session. Whatever
  the person creates can be deleted where it is listed.
- Code under test stays pure: no React or Expo imports. A
  migration with a rule worth keeping gets a case in
  `services/db/migrations.test.ts`.
<!-- end -->
<!-- if fullApp -->
- Never require a login to enter the app. Wrap only the premium
  part in `<PremiumGate>`.
- Writes to the user's tables start with `demandSigned()`, which
  stops them during a logout. One refresh at a time: refresh tokens
  work once, so keep the shared promise in `AuthContext`.
<!-- end -->
<!-- if storeKit -->
- Keep the `testID`s of tabs (`tab-<route>`), the language and
  theme pickers and onboarding: the store screenshot flow finds the
  screens by them.
- The store listings are files of the app (`store.config.json`,
  `fastlane/metadata/android/`): a change to what the app does is a
  change to them, and to `STORE.md`. The version moves only with
  `scripts/bump-version.sh`.

<!-- end -->
<!-- if deploy -->

## Production

`misc/` and `setup.sh`, `nginx.sh`, `cert.sh` and `deploy.sh` in `scripts/`
follow the three rules in the Production section of `README.md`: the
certificate before the file that names it, a unit valid as it is,
production values in the unit and secrets in `.env`. Anything that changes how the project
runs in production (env keys, ports, hosts, services) changes them
together.

<!-- end -->

## Commits and releases

The first line is short and lowercase: the area, a colon, what changed.
Then a blank line, and a body in plain sentences: what was wrong or
wanted, what changed, what was left out. The story goes in the body,
never in a longer first line.

```
login: the code expires in ten minutes

It was valid for a day, so a code read over a shoulder still worked
that night. It now expires ten minutes after it is sent, and asking
for a new one cancels the old. Codes already sent keep their day.
```

Every change a person would notice is a line under `[Unreleased]` in
`CHANGELOG.md`. The section of a version is also what
`umpordez release github` publishes as its release on GitHub.
