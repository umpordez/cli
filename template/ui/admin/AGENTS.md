# ui/admin/

Admin webapp: React 19, Vite, Tailwind 4, shadcn/ui, TanStack Query.
Port {{ADMIN_UI_PORT}}, talks to the API on {{API_PORT}}
([endpoints](../../docs/api.md)).

```
src/
├── router.tsx        every route, grouped by layout
├── layouts/          public, user, admin, account: who can enter + menu
├── pages/            one folder per layout
├── components/
│   ├── ui/           shadcn/ui primitives
│   └── *.tsx         shared pieces, listed below
├── hooks/queries/    one file per entity: reads and writes
├── hooks/            use-user, use-confirm, use-paged-search
├── i18n/             languages, texts, date formats
└── lib/              fetch-api, query-keys, types, formatters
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
| Box with a title, number card | `Section`, `StatCard` (`components/page`) |
| List with search and pages | `usePagedSearch` + `DataTable` |
| Label + input or select | `Field`, `SelectField` (`components/field`) |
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
3. **Route**: in `router.tsx`, under the layout it belongs to.
4. **Menu**: in `layouts/account.tsx` or `layouts/admin.tsx`.
5. **Texts**: in every file of `i18n/locales/`.

## Rules

- **`fetchApi()` for every request.** It sends the cookie and the
  language, and throws when the API answers an error, with the message
  already translated. Don't check `res.ok`.
- **Failed mutations already show a toast** (`lib/query-client.ts`).
  Handle only `onSuccess`.
- **Server data lives in TanStack Query**, not in `useState`. After a
  write: `invalidate(queryKeys.things.all)`.
- **No fixed text in JSX**, placeholders and `title` included: `t()`.
  For plurals the base key is the plural and `_one` the singular.
- **Hiding a button is not security.** The API checks the role too.
- Imports use `@/`. Styles are Tailwind classes with theme colors
  (`bg-primary`, `text-muted-foreground`), defined in `index.css`.
