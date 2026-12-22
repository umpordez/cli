# ui/admin/

Admin webapp: React 19, Vite, Tailwind 4, shadcn/ui, TanStack Query.
Port {{ADMIN_UI_PORT}}, talks to the API on {{API_PORT}}
([endpoints](../../docs/api.md)).

```
src/
├── router.tsx        every route, grouped by layout, loaded on demand
├── layouts/          public, user, admin, account: who can enter + menu
├── pages/            one folder per layout
├── components/
│   ├── ui/           shadcn/ui primitives
│   └── *.tsx         shared pieces, listed below
├── hooks/queries/    one file per entity: reads and writes
├── hooks/            use-user, use-confirm, use-paged-search
├── i18n/             languages, texts, date formats
└── lib/              fetch-api, return-to, query-keys, types, formatters
```

## Commands

```bash
npm run dev
npm run lint && npm run build     # before finishing
```

## Use what exists

| Need | Use |
|---|---|
| Page title with buttons | `PageHeader` (`components/page`) |
| Box with a title, number card | `Section`, `StatCard`, `StatNumber` (`components/page`) |
| Nothing to show yet | `EmptyState` (`components/page`) |
| A load that failed | `ErrorState` with `error` and `onRetry={refetch}` |
| While it loads | `Skeleton` in the shape of what is coming |
| List with search and pages | `usePagedSearch` + `DataTable` |
| Label + input or select | `Field`, `SelectField` (`components/field`), with `hint` and `error` |
| What the API refused, per field | `fieldErrors(mutation.error)` (`lib/fetch-api`) |
| Role select | `RoleField` (`components/role-field`) |
| Role and status labels | `RoleBadge`, `StatusBadge` (`components/badges`) |
| Bars per day | `BarChart` |
| Form in a modal | `Dialog`, see `pages/admin/users.tsx` |
| "Are you sure?" | `useConfirm()`, never `window.confirm` |
| Success message | `toast.success(t('…'))` |
| Dates and money | `formatDate`, `formatDateTime`, `formatCurrency` |
| Another primitive | `npx shadcn@latest add <name>` |

## Add a page

1. **Data**: `hooks/queries/use-things.ts`, with its key in
   `lib/query-keys.ts`. Copy `use-members.ts`.
2. **Page**: `pages/account/things.tsx`. `pages/admin/accounts.tsx` is
   the smallest list, `pages/admin/users.tsx` has create, edit and
   delete.
3. **Route**: in `router.tsx`, a `page('things', () => import(…))`
   under the layout it belongs to.
4. **Menu**: in `layouts/account.tsx` or `layouts/admin.tsx`.
5. **Texts**: in every file of `i18n/locales/`.

## Rules

- **`fetchApi()` for every request.** It sends the cookie and the
  language, and throws an `ApiError` when the API answers an error:
  `message` already translated, `status`, and a `code` to branch on
  (`error.code === 'emailInUse'`). Don't check `res.ok`.
- **Failed mutations already show a toast** (`lib/query-client.ts`).
  Handle only `onSuccess`.
- **Every read has three faces**: loading (`Skeleton`), failed
  (`ErrorState`) and empty (`EmptyState`). `DataTable` draws its own;
  give it `error` and `onRetry`.
- **It has to work on a phone** (360 px wide): columns that don't fit
  get `hidden sm:table-cell`, rows of buttons wrap.
- **A button with only an icon has an `aria-label`.** Help for a field
  goes in `hint`, not in the placeholder.
- **Send people to `loginUrl()`**, not `'/login'`: after signing in
  they come back to the page they asked for.
- **Server data lives in TanStack Query**, not in `useState`. After a
  write: `invalidate(queryKeys.things.all)`.
- **No fixed text in JSX**, placeholders and `title` included: `t()`.
  For plurals the base key is the plural and `_one` the singular.
- **Hiding a button is not security.** The API checks the role too.
- **Only `router.tsx` imports a page.** What two pages need moves to
  `components/`, `hooks/` or `lib/`; nothing comes from another
  package, the API's types included: they are declared in
  `lib/types.ts`. Imports use `@/`, never `../../`. Lint refuses
  the rest, at any depth under `src/pages/`
  ([code.md](../../code.md#structure)).
- Imports use `@/`. Styles are Tailwind classes with theme colors
  (`bg-primary`, `text-muted-foreground`), defined in `index.css`.
