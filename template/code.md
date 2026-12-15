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
- Import with the alias, never `../../`.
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
