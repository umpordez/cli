# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Guide for coding agents (and a quick map for people). `CLAUDE.md` only
imports this file, so there is one set of rules.

## Where things are

Each app is an independent npm package. Read its `AGENTS.md` before
changing it.

| Path | What it is | Guide |
|---|---|---|
<!-- if server -->
| `server/apps/api/` | API used by the app and admin, port {{API_PORT}} | [server/AGENTS.md](./server/AGENTS.md) |
| `server/apps/site-api/` | Public API, no login, port {{SITE_API_PORT}} | same |
| `server/core/` | Models, database, email, S3: all business logic | same |
<!-- end -->
<!-- if admin -->
| `ui/admin/` | Admin webapp (React), port {{ADMIN_UI_PORT}} | [ui/admin/AGENTS.md](./ui/admin/AGENTS.md) |
<!-- end -->
<!-- if site -->
| `ui/site/` | Public site (Express + EJS), port {{SITE_PORT}} | [ui/site/AGENTS.md](./ui/site/AGENTS.md) |
<!-- end -->
<!-- if mcpServer -->
| `mcp/` | MCP server for AI apps: stdio, and HTTP on port {{MCP_PORT}} | [README.md](./README.md#mcp-server) |
<!-- end -->
<!-- if mobile -->
| `mobile/{{PROJECT_SLUG}}/` | Mobile app (Expo) | [AGENTS.md](./mobile/{{PROJECT_SLUG}}/AGENTS.md) |
| `scripts/` | Build, run, icons, versions, database | [docs/scripts.md](./docs/scripts.md) |
<!-- end -->

| Read | When |
|---|---|
| [code.md](./code.md) | Before writing any code: style rules |
| [docs/product.md](./docs/product.md) | Deciding what to build, or how something should read |
<!-- if server -->
| [docs/api.md](./docs/api.md) | Calling or changing an endpoint |
| [docs/architecture.md](./docs/architecture.md) | Adding a feature: patterns with examples |
<!-- end -->
<!-- if deploy -->
| [docs/deploy.md](./docs/deploy.md) | Anything that changes how it runs in production: env keys, ports, hosts, services. `misc/` and `scripts/setup.sh`, `scripts/deploy.sh` follow its three rules |
<!-- end -->
<!-- if mobile -->
| [docs/mobile.md](./docs/mobile.md) | Running the app, native code, sign-in and store setup |
<!-- end -->
<!-- if storeKit -->
| [docs/store.md](./docs/store.md) | Store listings: where the texts are, how they are sent to each store, what only the consoles do; `node scripts/check-store.mjs` |
| [docs/screenshots.md](./docs/screenshots.md) | Capturing and framing the store screenshots |
| [docs/releases/](./docs/releases/README.md) | Cutting a release: the order, `./scripts/release.sh`, store texts, then `docs/releases/<version>.md` |
<!-- end -->

Every doc of the project lives in `docs/`, for every app, indexed in
[docs/README.md](./docs/README.md); next to the code there is only each
app's `AGENTS.md` and `README.md`. A new doc goes there, linked from
the index.

## Commands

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

## Rules that apply everywhere

- 4 spaces, semicolons, 80 columns, braces on every `if` and loop.
- No `any`. No silent `catch`: log the error or let it propagate.
- Code, comments and logs in English. Everything a person reads goes
  through `t()`.
- New code follows the five structure rules of
  [code.md](./code.md#structure): one folder per feature, import
  borders kept by lint, code that says what it does, packages that
  never import each other, names that carry a file's constraints.
<!-- if server -->
- Routes call models; only models touch the database.
- Every query on account data filters by `account_id`.
- An endpoint changed? Update `docs/api.md` (`npm test` checks that
  every route is there).
<!-- end -->
<!-- if mobile -->
- Expo decides the native dependency versions: `npx expo install <pkg>`,
  never a manual bump. Never a bare `expo prebuild`: it recreates
  `ios/` and `android/`. Use `./scripts/prebuild.sh`.
<!-- end -->

## Commits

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

<!-- if !mcpOnly -->
## Languages

This project speaks {{LOCALE_LIST}}. Every app keeps its texts in
`i18n/locales/<code>.ts`, and the default language defines the keys:
`tsc` fails when another one is missing a key. So a new text is one
key, added to every file in that folder.

To add a language: `umpordez add <code>` if the CLI ships it (run
`umpordez add` to list them), otherwise copy a locale file and register
it in the `index.ts` next to it.
<!-- end -->
<!-- if mcpServer -->

## MCP server

How it is organized and how to add a tool is in
[README.md](./README.md#mcp-server).

- What an AI app reads from `mcp/` is English, whatever the languages
  of the project: `about`, the errors and the guide are written for a
  model.
- A tool answers with what its `output` schema says, and only that:
  the result is parsed with it, so a field that is not declared never
  leaves. Clients get it as `structuredContent` and as text.
- A failure is `throw new ToolError(code, message, next)`: the model
  reads `code: message. next` and tries another way. Any other error
  is logged whole and answered as `internal`, with no message and no
  stack.
- What comes from outside (a file, a page, an API, a row a person
  wrote) is returned through `untrusted(source, text)`, and never
  placed in `about` or in the guide.
- No tool deletes, and none returns a token, a password or a key. A
  tool that changes something says so with `changes: true`.
- stdout is the protocol on stdio: write with the logger, never
  `console.log`.
- `src/protocol/` imports nothing of this server and has no dependency
  but zod. `umpordez update` keeps it current: do not edit it.
- Lint keeps the borders: a tool imports `../kit.js` and its own
  files, never another tool; services, resources and prompts never
  import the registry or a transport; nothing climbs two folders.
- HTTP stays closed by default. A new variable is a key of
  `src/config.ts`, parsed with zod, with a row in the README table.
<!-- end -->
<!-- if server -->

## Data model

```
users ── user_in_accounts (role) ── accounts ── your tables (account_id)
```

A user can belong to many accounts (tenants), with a role in each:
`owner`, `manager` or `user`. `users.role = 'admin'` is a platform
admin, who can enter every account.
<!-- end -->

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
