# mobile/{{PROJECT_SLUG}}/

Expo + React Native + TypeScript. Local-only starter: SQLite on the
device is the only data store.

```
App.tsx                  opens the database, then renders the routes
src/
├── routes/              tabs and stack, typed params
├── pages/               Home (example CRUD), Settings
├── services/db/         SQLite connection + migrations
├── services/items.ts    SQL of the `items` table
├── hooks/useQuery.ts    read from a service, re-read after a write
├── components/ui/       T, Card, Button, Screen…: build screens from these
├── components/          ThemePicker, LanguagePicker, ToastConfig
├── contexts/            ThemeContext (skin + light / dark / system)
├── theme/colors.ts      the skins; the first one is the project color
└── i18n/locales/        texts, one file per language
```

## Commands

```bash
npm run ios                             # first run builds the app
npm run start                           # then this is enough
npm run typecheck && npm run lint       # before finishing
../../scripts/db.sh "SELECT …"          # query the simulator's database
```

## Add a table

1. Append a migration to `src/services/db/migrations.ts`.
2. Copy `src/services/items.ts` and write its SQL.
3. In the screen: `const { data, mutate } = useQuery(listThings);`

## Add a screen

1. `src/pages/Thing.tsx`; copy `Home.tsx`.
2. Its params in `src/routes/types.ts`, its entry in
   `src/routes/index.tsx`.
3. Its texts in every file of `src/i18n/locales/`.

## Rules

- **Services own data access.** Only they call `getDb()` and contain
  SQL; screens use them through `useQuery`.
- **Migrations run by position.** Never edit, reorder or remove one
  that already ran.
- **Bind values** with `?`, never glue them into the SQL.
- **Every text goes through `t()`**, colors come from `useTheme()`.
  Prefer `components/ui` over new styles: `<T variant="h3">`,
  `<Card>`, `<Button>`.
- **Expo decides the native versions.** `npx expo install <pkg>` to add,
  `npx expo install --check` to verify.
- **Not an Expo Go app.** Run `npm run ios` / `npm run android` again
  after adding a native package.
- **Never `expo prebuild --clean`**: it deletes manual edits in `ios/`
  and `android/`.
<!-- if storeKit -->
- **Keep the `testID`s** of tabs (`tab-<route>`), the language and
  theme pickers and onboarding: the store screenshot flow
  (`scripts/screenshots.flow.yaml`) finds the screens by them.
<!-- end -->
<!-- if server -->
- **The API is optional.** `src/services/fetch-api.ts` calls the public
  one (`server/apps/site-api`); the app keeps working without it.
<!-- end -->
