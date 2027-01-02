---
name: project-structure
description: Where a file lives, what it is called and what it may import. Use before creating, moving or renaming a file or a folder, and when lint refuses an import.
---

# Structure

Where code lives, for new code and code you are changing anyway:
nothing is moved or renamed only to fit.

1. One folder per feature. Its screens or routes, the components
   and hooks only it uses, its service, its texts, its tests.
2. Imports have borders, and lint keeps them. A feature does not
   reach into another feature's folder; what two need moves to a
   shared place with a name. The borders are the
   `no-restricted-imports` entries of each `eslint.config`: a new
   border is a new entry there.
3. Packages never import each other, not even a type, by a
   relative or an absolute path. They talk over HTTP, and each one
   declares the types of what it reads.
4. A file's name carries its constraints. When a file lives under
   rules the rest does not (must stay pure, runs elsewhere, is
   generated), its name or its folder says so.

## Imports

Import with the alias, never `../../`: lint refuses two `../` in a row.
In the mobile app `@/` is `src/`. <!-- if mobile -->
In the admin `@/` is `src/`, and `@shared/` is `shared/`. <!-- if admin -->
In the server an alias is the name of its folder: `#core/`, `#apps/`, <!-- if server -->
`#console/`, `#i18n/`, `#tests/`. `#apps-shared/` is `apps/shared/`, and <!-- if server -->
`#shared/` is `shared/`, with types only. They end in `.js` even for <!-- if server -->
`.ts` files. <!-- if server -->
The site has no alias, and no file deep enough to need one. <!-- if site -->
In the server: `#core/`, `#apps/`, `#console/`, `#tests/`, ending in <!-- if mcpServer !server -->
`.js` even for `.ts` files. <!-- if mcpServer !server -->

## The borders of each package

| Package | A feature is | Lint refuses |
|---|---|---|
| `mobile/{{PROJECT_SLUG}}/` | `src/pages/<feature>/`: its screens, components, hooks and tests. Its data is `src/services/<feature>.ts` | another package; `../../`; a screen imported by shared code; another feature's folder <!-- if mobile --> |
| `server/` | `apps/api/routes/<name>.ts`, `core/models/<name>.ts` and its test, with the same name | another package; `../../`; `apps/` imported by `core/`, `i18n/`, `emails/` or `migrations/`; one API imported by the other; `knex` in `apps/` <!-- if server --> |
| `server/apps/mcp/` | `tools/<name>.ts`, its line in `registry.ts` and its test in `tests/mcp/`. Its data is `core/models/<name>.ts` | the rules of `server/`; `apps/api/` and `apps/site-api/`, which cannot import it either, nor can `apps/shared/` <!-- if mcpServer server --> |
| `ui/admin/` | `src/pages/<layout>/<feature>.tsx` and `src/hooks/queries/use-<feature>.ts` | another package; `../../`; `@/pages/…` anywhere but `src/router.tsx`; another folder of `src/pages/` <!-- if admin --> |
| `ui/site/` | a view in `views/pages/`, its route in `app.ts`, its texts under one key | another package; `../../` <!-- if site --> |
| `server/` | `apps/mcp/tools/<name>.ts`, its line in `registry.ts` and its test in `tests/mcp/`. Its data is `core/<name>.ts` | another package; `../../`; `apps/` imported by `core/`; the registry, the configuration or `app.ts` imported by a tool, a resource or a prompt; anything of the project but the log of `core/` imported by `apps/mcp/runtime/` <!-- if mcpServer !server --> |

## Names that carry a rule

| Name or folder | What it tells |
|---|---|
| `base-*.ts` | a class that others extend, alone in its file: what changes there changes in all of them |
| `*.test.ts` | runs in `node:test`, never ships; no other file imports it |
| `i18n/locales/<code>.ts` | texts only; the default language defines the keys <!-- if !mcpOnly --> |
| `server/apps/mcp/tools/toolkit.ts` | all a tool imports besides packages <!-- if mcpServer !server --> |
| `server/apps/mcp/runtime/` | the SDK put to use: knows nothing of this project <!-- if mcpServer --> |
| `mobile/{{PROJECT_SLUG}}/src/components/ui/` | the UI kit: knows no feature and no data <!-- if mobile --> |
| `ui/admin/src/components/ui/` | shadcn/ui as it came: not restyled, not linted for format <!-- if admin --> |
| `server/migrations/` | ran somewhere already: never edited, only added <!-- if server --> |
| `server/core/models/` | the only place with SQL <!-- if server --> |
| `shared/*.d.ts` | types only, imported with `import type`: the build of the server leaves them out <!-- if server --> |

## File names

| What | How | Example |
|---|---|---|
| Files | kebab-case | `fetch-api.ts`, `use-user.tsx` |
| Screens and components in the mobile app | PascalCase | `Home.tsx` <!-- if mobile --> |
| Migrations | timestamp first | `20260208000000_create-products.ts` <!-- if server --> |
| Database columns | snake_case | `utc_created_on` <!-- if server --> |
| Variables and functions | camelCase | `accountRole` |
