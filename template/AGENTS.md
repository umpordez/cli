# {{PROJECT_NAME}}

{{PROJECT_DESCRIPTION}}

Rules for coding agents and people. How it works and how to run it is
in [README.md](./README.md), and the rules of each piece are in its
[skill](#skills). `CLAUDE.md` only imports this file.

## Three rules before any other

- **No comments in code.** Lint refuses them. What a line cannot say
  goes in a name or in the commit body.
- **No em dash, no en dash,** in code, texts or docs, and no hyphen
  joining two parts of a sentence. Lint refuses the two characters
  (`local/no-dashes`): write a comma, a colon or a new sentence.
- **Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`,
  `STORE.md`, <!-- if storeKit -->
  `AGENTS.md`, `CLAUDE.md` and the `SKILL.md` of each skill.**
  Never create another, and never write documentation unless the owner
  asks: say it in the reply or in the commit.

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

## Skills

What only some tasks need is in `.agents/skills/<name>/SKILL.md`. Open
the ones of your task before the first edit, and no other: they are
rules, as these are.

| Before you | Read |
|---|---|
| Write a function, a component, a file, or refactor | [simple-code](./.agents/skills/simple-code/SKILL.md) |
| Change `server/` | [server-feature](./.agents/skills/server-feature/SKILL.md) <!-- if server --> |
| Change `server/apps/mcp/` | [mcp-tool](./.agents/skills/mcp-tool/SKILL.md) <!-- if mcpServer --> |
| Change `ui/admin/` | [admin-page](./.agents/skills/admin-page/SKILL.md) <!-- if admin --> |
| Change `ui/site/` | [site-page](./.agents/skills/site-page/SKILL.md) <!-- if site --> |
| Change `mobile/` | [mobile-screen](./.agents/skills/mobile-screen/SKILL.md) <!-- if mobile --> |
| Change `misc/`, a port, a host or a deploy | [production](./.agents/skills/production/SKILL.md) <!-- if deploy --> |
| Look for a bug | [fix-bug](./.agents/skills/fix-bug/SKILL.md) |
| Say that it is done, or commit | [finish-change](./.agents/skills/finish-change/SKILL.md) |
| Release a version | [release-version](./.agents/skills/release-version/SKILL.md) |
| Write down a rule or a skill | [keep-a-lesson](./.agents/skills/keep-a-lesson/SKILL.md) |

## Before finishing

Run in each package you touched:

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
