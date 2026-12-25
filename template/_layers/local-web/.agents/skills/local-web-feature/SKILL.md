---
name: local-web-feature
description: The rules of this local web app and the order to build a feature in it. Use before changing the server, the database, the pages or the command, such as a table, a field, a route, a page, a setting or a subcommand.
---

# Build a feature

[Make it yours](../../../README.md#make-it-yours) in the README says
which files each kind of change touches. Open only that section, and
copy `items`, which goes all the way through.

A resource has the same name in each place, in this order: migration,
`shared/items.ts`, `server/core/models/items.ts`,
`server/apps/api/routes/items.ts`, `web/src/hooks/use-items.ts`,
`web/src/pages/items.tsx`, the texts, `tests/items.test.ts`.

## Server

- It listens only on `127.0.0.1` and checks the `Host` header. That is
  what protects the data without a login: do not open it to the network
  and do not enable CORS.
- A route parses with zod, calls the model and answers with `ok`. The
  queries live in `server/core/models/`, with values as parameters.
- The condition goes in the `UPDATE` or the `DELETE` itself, never in a
  `SELECT` before it.
- An error is `new HttpError('notFound', 404)`. The code is in
  `shared/errors.ts` and its text under `errors` in every language.
- Every table has `id` (UUID), `utc_created_on` and `utc_updated_on`. A
  migration that ran somewhere is never edited: write the next number.
- Work that takes long does not belong in a route.

## Pages

- `fetchApi()` for every request, inside a hook of React Query. After a
  write, `invalidate()`.
- Reuse `web/src/components/` (`DataTable`, `Field`, `PageHeader`)
  before writing a component. `web/src/components/ui/` is shadcn/ui as
  it came.
- An icon is one of `lucide-react`, never an emoji.
- Everything a person reads goes through `t()`, in every language. The
  terminal speaks English.

## The command

- `doctor` and `status` only look: they never create a database, a
  table or a file.
- An error someone will run into gets a sentence in `explain()`, in
  `cli.ts`, that says what to do.
- What the UI imports goes in `devDependencies`, since Vite bundles it.
  Only what `cli.ts` and `server/` import goes in `dependencies`.
- The Node version is written in three places that a test keeps equal:
  `engines`, `bin/{{PROJECT_SLUG}}.cjs` and `server/console/checks.ts`.
