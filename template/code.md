# Code standards

## Style

- 4 spaces, semicolons, LF, single quotes, no trailing commas.
- 80 columns (100 in JSX). Break long conditions before the operator:

```ts
if (
    role !== 'owner'
    && role !== 'manager'
) {
    return;
}
```

- **Always braces** on `if`, `else`, `for` and `while`.
- **Less code.** Reuse what exists before writing a new helper. Add an
  abstraction when there is a second use, not before.
- **Comments say why**, not what. No commented-out code.

## Structure

Five rules about where code lives and what it says. They are the
direction for new code and for code you are changing anyway: nothing is
moved, renamed or stripped only to fit them. The starter is small and
partly split by kind (`pages/`, `services/`, `hooks/`); a feature
moves into its folder when it is worked on.

1. **One folder per feature.** What belongs to a feature lives
   together: its screens or routes, the components and hooks only it
   uses, its service, its texts, its tests. A person or an agent
   changing it reads one folder. Where that folder is, in each
   package, is in the table below.
2. **Imports have borders, and lint keeps them.** A feature does not
   reach into another feature's folder. What two features need moves
   to a shared place with a name (`components/`, `hooks/`,
   `services/`, `lib/`, `core/`). The borders are the
   `no-restricted-imports` entries of each `eslint.config`, so
   `npm run lint` fails on a crossing: a new border is a new entry
   there, not a sentence here.
3. **The code says what it does.** A name, a smaller function or a
   type comes before a comment. What is left to write is the why the
   code cannot say: a limit of a library, an order that matters, a
   decision. That comment stays.
4. **Sides never import each other, not even a type.**
<!-- if !localWeb -->
   The sides are the packages of the project. They talk over HTTP,
   never through a file of the other, and each one declares the types
   of what it reads. There is no shared package yet: the first type
   that must be the same file on two sides gets a `shared/` at the
   root, never an import across.
<!-- end -->
<!-- if localWeb -->
   The sides are `server/` (with `cli.ts`) and `web/`. What both need
   lives in `shared/`, which imports neither, so it can hold only
   types and constants.
<!-- end -->
5. **A file's name carries its constraints.** When a file lives under
   rules the rest of the code does not (runs on every frame, must stay
   pure, runs in another runtime, is generated, must not import
   something), its name or its folder says so, before the file is
   opened: a suffix like `.hot.ts`, a folder like `widget/`. The ones
   in use are listed below; the next file that needs one gets it, and
   a row there.

| Package | A feature is | Lint refuses |
|---|---|---|
<!-- if mobile -->
| `mobile/{{PROJECT_SLUG}}/` | `src/pages/<feature>/`: its screens, the components, hooks and tests only it uses. Its data is `src/services/<feature>.ts`, because screens never open the database; its texts are one key in each language file | another package; `../../`; a screen imported by `components/`, `contexts/`, `hooks/`, `i18n/`, `services/`, `theme/` or `utils/`; another feature's folder from any file under `src/pages/<feature>/`, however deep (inside its feature a file uses `./` and one `../`) |
<!-- end -->
<!-- if server -->
| `server/` | layered on purpose: `apps/api/routes/<name>.ts`, `core/models/<name>.ts` and its test, with the same name | another package; `../../`; `apps/` imported by `core/`, `i18n/`, `emails/` or `migrations/`; one API imported by the other; `knex` in `apps/` |
<!-- end -->
<!-- if admin -->
| `ui/admin/` | `src/pages/<layout>/<feature>.tsx` and `src/hooks/queries/use-<feature>.ts`; a folder `src/pages/<layout>/<feature>/` once it has parts of its own | another package; `../../`; `@/pages/…` anywhere but `src/router.tsx`; another folder of `src/pages/` from a page or from a file of its folder, however deep |
<!-- end -->
<!-- if site -->
| `ui/site/` | a view in `views/pages/`, its route in `app.ts`, its texts under one key | another package; `../../` |
<!-- end -->
<!-- if localWeb -->
| this package | a resource has the same name in `shared/`, `server/models/`, `server/routes/`, `web/src/hooks/` and `web/src/pages/`; a piece with more than that is `server/<piece>/` and `web/src/<piece>/` (its page, its hook, its texts) | `web/` in `server/` or `cli.ts`; `server/` in `web/`; either one in `shared/`; `../../` in `web/` |
<!-- end -->

| Name or folder | What it tells |
|---|---|
| `*.test.ts` | runs in `node:test`, never ships; no other file imports it |
| `i18n/locales/<code>.ts` | texts only, one file per language; the default language defines the keys |
<!-- if mobile -->
| `components/ui/` in the mobile app | the UI kit: knows no feature and no data |
| `assets/` in the mobile app | outside `src/`, so outside `@/`: an image is a `require('../../assets/…')` |
<!-- end -->
<!-- if admin -->
| `components/ui/` in the admin | shadcn/ui as it came: not restyled, not linted for format |
<!-- end -->
<!-- if server -->
| `migrations/` | ran somewhere already: never edited, only added |
| `core/models/` | the only place with SQL |
<!-- end -->
<!-- if localWeb -->
| `migrations/` | ran somewhere already: never edited, only added |
| `server/` | no alias, `../../shared/…` allowed: `tsc` compiles it and node runs the result as it is |
| `server/models/` | the only place with queries |
| `shared/` | imported by both sides, imports neither |
| `extras.ts` | written by `umpordez add`: left as it is |
| `web/src/components/ui/` | shadcn/ui as it came: not restyled, not linted for format |
<!-- end -->

## Names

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
<!-- if localWeb -->
| Migrations | number first | `0002-companies.sql` |
| Database columns | snake_case | `utc_created_on` |
<!-- end -->
| Variables and functions | camelCase | `accountRole` |

## TypeScript

- Strict. No `any`: use `unknown` and narrow it.
- `interface` for objects; explicit return types on exported functions.
- Import with the alias, never `../../`: lint refuses two `../` in a
  row. `./` and one `../` are for a file's own folder and the one
  above it.
<!-- if mobile -->
  In the mobile app `@/` is `src/`, for Metro, `tsc` and the tests.
<!-- end -->
<!-- if admin -->
  In the admin `@/` is `src/`.
<!-- end -->
<!-- if server -->
  In the server: `#core/`, `#shared/`, `#api/`, `#root/`, `#tests/`.
<!-- end -->
<!-- if site -->
  The site has no alias, and no file deep enough to need one.
<!-- end -->
<!-- if localWeb -->
  In `web/`, `@/` is `web/src/` and `@shared/` is `shared/`.
  `server/` has no alias and is the one exception (table above).
<!-- end -->
<!-- if server -->
- Data from outside goes through zod before use.
<!-- end -->
<!-- if localWeb -->
- Data from outside goes through zod before use.
<!-- end -->

## Errors

Never ignore one. Log it, or don't catch it:

```ts
// bad
try { await remove(key); } catch {}

// good
try {
    await remove(key);
} catch (err) {
    logger.error('{files} remove failed', err);
}
```
<!-- if !server -->

There is no `logger` here: use `console.error('[area] what failed', err)`.
<!-- end -->

## Languages

Code, comments and logs in English. Everything a person reads goes
through `t()` and exists in every file of `i18n/locales/`.
<!-- if server -->

## Database

- Migrations in raw SQL. Never edit one that already ran elsewhere.
- Every table: `id` (UUID), `utc_created_on`, `utc_updated_on`. Account
  data: `account_id`, with a foreign key and an index.
- Values always as parameters, never glued into the SQL.

## Security

- Passwords with bcrypt. Logins in httpOnly cookies, never in
  `localStorage`.
- Filter by `account_id`, and check the role before a write.
- S3 files are private: save the key, send a signed URL.
- Uploads always have a list of allowed types and a maximum size.
<!-- end -->
<!-- if localWeb -->

## Database

- Never edit a migration that already ran: add another file.
- Every table: `id` (UUID), `utc_created_on`, `utc_updated_on`.
- Values always as parameters, never glued into the SQL.
<!-- end -->
