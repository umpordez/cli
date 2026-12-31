---
name: simple-code
description: Keeps the code small, with each thing written once and in the right place. Use before writing a new function, component, type, file or dependency, when two pieces of code look alike, and when asked to simplify, clean up or refactor.
---

# Simple code

The best change deletes something. The next best uses what is already
here. New code comes last.

## Before writing

1. Say the change in one sentence and build only that. No option, flag
   or parameter for a case nobody asked for.
2. Search by what the thing does, not by the name you would give it.
   The table below says where.
3. Read one neighbor that does the same kind of thing, whole, and copy
   its shape and its names. Two ways of doing one thing cost more than
   either.
4. Touch the fewest lines. A condition that works is not rewritten
   because yours is nicer.

## What already exists

| Need | Look in |
|---|---|
| An error, a transaction, a password, a file in S3, an email | `server/core/` <!-- if server --> |
| A field of a body, an id in the path, pages and search | `server/apps/shared/schemas.ts` <!-- if server --> |
| Who is signed in, which account, which role, a rate limit | `server/apps/shared/utils.ts`, `server/apps/shared/middlewares/` <!-- if server --> |
| A list with search and pages in SQL | `pageOf()`, `totalOf()` and `paginate()` in `server/core/models/pages.ts` <!-- if server --> |
| The log, the `.env`, the data the tools read | `server/core/` <!-- if mcpServer !server --> |
| A page title, a table, a field, an empty or failed state | `ui/admin/src/components/` <!-- if admin --> |
| A date, a number, money | `ui/admin/src/lib/utils.ts` <!-- if admin --> |
| The header, the footer, the SEO tags | `ui/site/views/partials/` <!-- if site --> |
| A button, a row, a card, a sheet, an empty state | `mobile/{{PROJECT_SLUG}}/src/components/` <!-- if mobile --> |
| A date, a timeout, a vibration, the size of the screen | `mobile/{{PROJECT_SLUG}}/src/utils/` <!-- if mobile --> |
| A type or a constant that both sides read | `shared/` <!-- if localWeb --> |
| The database, an error, the configuration | `server/core/` <!-- if localWeb --> |
| Who gets in, a zod schema | `server/apps/shared/` <!-- if localWeb --> |
| A table, a field, a page title | `web/src/components/` <!-- if localWeb --> |
| Anything else | Node, then a package already in `package.json` |

A new dependency is the last resort, and the reply says why.

## Where new code goes

Take the first line that fits. Moving down later is cheap, and a
shared place with one user is not shared.

| Who uses it | Where it lives |
|---|---|
| One file | That file, not exported |
| One feature | The folder or the file of the feature |
| Two features of the server | `server/core/` for data and business, `server/apps/shared/` for HTTP <!-- if server --> |
| Two apps of the server | The same two places: an app never imports another <!-- if server --> |
| Two tools | A file in `server/core/` <!-- if mcpServer !server --> |
| Two pages of the admin | `src/components/`, `src/hooks/` or `src/lib/` <!-- if admin --> |
| Two pages of the site | `views/partials/` <!-- if site --> |
| Two screens of the app | `src/components/`, `src/hooks/`, `src/services/` or `src/utils/` <!-- if mobile --> |
| Two apps in `server/apps/` | `server/core/`, or `server/apps/shared/` for HTTP <!-- if localWeb --> |
| The server and the UI | `shared/`, only types and constants <!-- if localWeb --> |
| Two packages | Nowhere: they talk over HTTP, and each declares the types it reads <!-- if !localWeb --> |

Merge two pieces of code when a change to one must always be made to
the other. Leave them apart when they only look alike today: a shared
function full of `if`s is worse than two short ones.

## What to undo

| Sign | Do |
|---|---|
| A function or a constant of the module used once, that says no more than its body | Inline it |
| A delay, a retry or an extra argument "to be safe" | Delete it, unless you saw it fail without it |
| A boolean parameter that picks between two bodies | Two functions |
| A function that declares others inside to share its variables | A class, as in the `code-style` skill |
| The same `if` on a kind, or optional functions, in who calls | A class for each kind over one base that says what each must have |
| Optional fields that only make sense together | A union with a `kind` |
| State that could be computed from other state | Compute it |
| A check for what the type already guarantees | Delete it: validate once, where the data comes in |
| A `catch` that hides or only rethrows | Delete it |
| The old way kept next to the new one | Move every caller and delete the old in the same change |
| A special case in the middle of a general flow | Make it the flow, or move it to who needs it |
| Two processes or requests that write the same row, file or key | One place for each, joined when read. A lock only when it has to be one |
| A file about two subjects | One file each, named by the subject |

## Refactoring

Behavior stays the same. Have a test that passes before you start, move
in small steps, and keep a new feature or a bug fix out of it. When the
result leaves no less to read, go back to what was there.
