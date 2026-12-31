---
name: admin-page
description: The rules of the admin webapp and the parts it is built from. Use before changing anything in ui/admin/, such as a page, a table, a form, a dialog, a query, a menu entry or a color.
---

# Work in the admin

[Admin webapp](../../../README.md#admin-webapp) in the README has the
table of what to use for each need and the steps to add a page. Open
only that section, before writing a component.

Copy the page closest to yours: `ui/admin/src/pages/admin/accounts.tsx`
is the smallest list, `ui/admin/src/pages/account/members.tsx` has
create, edit, remove and roles, and
`ui/admin/src/hooks/queries/use-members.ts` has its data.

## Data

- `fetchApi()` for every request. It throws an `ApiError` with a
  translated `message`, a `status` and a `code` to branch on: do not
  check `res.ok`.
- What comes from the server lives in TanStack Query, never copied into
  `useState`. After a write: `invalidate(queryKeys.members.all)`.
- A failed mutation already shows a toast: handle only `onSuccess`, and
  put `fieldErrors()` in the fields.
- What the API answers has its type in `shared/`, which the server uses
  too: `import type { Member } from '@shared/account'`. What only one
  hook reads stays in the hook. Never import from the server.
- No `useEffect` to compute a value or to answer a click: compute it
  while rendering, or do it in the handler.

## Screens

- Every read has three faces: loading (`Skeleton`), failed
  (`ErrorState`) and empty (`EmptyState`). `DataTable` brings the three.
- It works at 360 px wide: a column that does not fit gets
  `hidden sm:table-cell`.
- Colors are the theme's (`bg-primary`, `text-muted-foreground`), so
  light and dark both work.
- `ui/admin/src/components/ui/` is shadcn/ui as it came. Do not restyle
  it: wrap it in `ui/admin/src/components/`.
- "Are you sure?" is `useConfirm()`, never `window.confirm`.

## Texts and people

- No fixed text in JSX, placeholders and `title` included: `t()`, in
  every language.
- An icon is one of `lucide-react`, never an emoji.
- A button with only an icon has an `aria-label`. Help for a field goes
  in `hint`.
- Send people to `loginUrl()`, not to `'/login'`.
- Hiding a button is not security: the API checks the role too.

## Borders

Only `ui/admin/src/router.tsx` imports a page. A page does not import
from the folder of another layout: what two need goes in
`ui/admin/src/components/`, `ui/admin/src/hooks/` or `ui/admin/src/lib/`.
