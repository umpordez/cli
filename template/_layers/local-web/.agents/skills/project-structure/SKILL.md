---
name: project-structure
description: Where a file lives, what it is called and what it may import. Use before creating, moving or renaming a file or a folder, and when lint refuses an import.
---

# Structure

1. One folder per feature. A resource has the same name in
   `shared/`, `server/core/models/`, `server/apps/api/routes/`,
   `web/src/hooks/` and `web/src/pages/`; a piece with more than that
   is an app, `server/apps/<piece>/`, and `web/src/<piece>/` (its page, its hook, its texts).
2. Imports have borders, and lint keeps them: the
   `no-restricted-imports` entries of `eslint.config.js`.
3. `server/` (with `cli.ts`) and `web/` never import each other, not
   even a type. What both need lives in `shared/`, which imports
   neither, so it holds only types and constants.
4. A file's name carries its constraints.

## Names that carry a rule

| Name or folder | What it tells |
|---|---|
| `*.test.ts` | runs in `node:test`, never ships |
| `migrations/` | ran somewhere already: never edited, only added |
| `server/` | imports with `#core/`, `#shared/` (`server/apps/shared/`), `#api/`, `#root/` (`server/`) and `#contract/` (`shared/`), ending in `.js`, never `../../` |
| `server/core/` | never imports `server/apps/` |
| `server/apps/<name>/` | never imports another app: what two need lives in `server/apps/shared/` or in `server/core/` |
| `server/core/models/` | the only place with queries |
| `web/` | imports with `@/` (`web/src/`) and `@shared/`, never `../../` |
| `extras.ts` | written by `umpordez add`: left as it is, with the `...extras()` that ends each language file |
| `web/src/components/ui/` | shadcn/ui as it came: not restyled, not linted for format |

Files are kebab-case, database columns snake_case, and a migration has
its number first (`0002-companies.sql`).
