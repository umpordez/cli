# mobile/{{PROJECT_SLUG}}/

Expo + React Native + TypeScript. Local-only starter: SQLite on the
device is the only data store.

```
App.tsx                  opens the database, then renders the routes
src/
├── routes/              tabs and stack, typed params; navigation.ts
│                        opens a screen from outside one
├── pages/               Home (example CRUD), Settings
├── services/db/         SQLite connection + migrations
├── services/items.ts    SQL of the `items` table
├── services/prefs.ts    small JSON values: getJsonPref / setJsonPref
├── services/review-prompt.ts  when to ask for a store rating
├── hooks/useQuery.ts    read from a service, re-read after a write
├── hooks/useReduceMotion.ts   the system's "reduce motion" setting
├── components/ui/       T, Screen, Card, Row, Button, EmptyState…
├── components/          Sheet, ToastConfig, ThemePicker, LanguagePicker
├── contexts/            ThemeContext (skin + mode), DialogContext
├── theme/               colors.ts: the skins, the first one is the
│                        project color; contrast.ts and its test
├── utils/               date.ts (local days), async.ts (timeouts),
│                        haptics.ts, responsive.ts (tablet column)
└── i18n/locales/        texts, one file per language
```

## Commands

```bash
npm run ios                             # first run builds the app
npm run start                           # then this is enough
npm run typecheck && npm run lint && npm test   # before finishing
../../scripts/db.sh "SELECT …"          # query the simulator's database
```

## Add a table

1. Append a migration to `src/services/db/migrations.ts`.
2. Copy `src/services/items.ts` and write its SQL.
3. In the screen: `const { data, mutate } = useQuery(listThings);`

## Add a screen

1. `src/pages/Thing.tsx`; copy `Home.tsx`. `<Screen title back>` gives
   the header; lists are `<RowGroup>` of `<Row>`, and an empty one is
   an `<EmptyState>`.
2. Its params in `src/routes/types.ts`, its entry in
   `src/routes/index.tsx`.
3. Its texts in every file of `src/i18n/locales/`.

## Where a new feature goes

A feature is a screen in the stack, opened from a row or a tile of an
existing tab. It gets its own tab only when people open it every
session: a tab bar holds five at most. Its data is one table and one
service; whatever the person creates can be deleted where it is
listed.

## Colors and contrast

Skins live in `src/theme/colors.ts`, each with a light and a dark
palette; screens read `useTheme().colors`. `npm test` runs
`src/theme/colors.test.ts`, which checks every skin and mode against
WCAG 2.2 (the pairs are in `palettePairs()`, `src/theme/contrast.ts`):
4.5:1 for every text tone on every surface and tint, 3:1 for
`borderStrong`, a visible step between surfaces. When a check fails,
change lightness or saturation, never the hue.

- Ink on a solid `primary` / `success` / `danger` fill is `onPrimary`.
- Ink on the gradient (hero cards, `gradient` buttons) is `onHero`,
  captions `onHeroSoft`, never `onPrimary`: that one is dark in dark
  mode. Translucent white there is `heroGlass`.
- A white pill on a hero card is `<Button variant="light">`.
- Inputs and unchecked boxes are outlined with `borderStrong`;
  `border` is for dividers and card outlines.
- Surfaces are a ladder: `bg`, `cardAlt` (soft cards, chips, icon
  buttons), `bgSoft` (tracks, inputs), with `card` above in light
  mode. A chip inside a soft card takes `background={colors.bgSoft}`.
- No color literal in `pages/` or `components/`. A one-off alpha is
  `tint(colors.primary, 0.4)`; the dim behind a sheet is `scrim`.

## Asking and telling

- A confirmation is `useDialog()` (`contexts/DialogContext`), never
  `Alert.alert`. Its buttons are verbs ("Delete list"), not "OK".
- What can be undone is not asked: do it, then
  `showUndo(message, restore)`. `showToast('success' | 'error', …)`
  for the rest (`components/ToastConfig`).
- More room than a dialog: `components/Sheet`. One choice from a
  list: `PickerSheet` (`components/ui`).
- A store rating is asked only by `noteHappyMoment()`
  (`services/review-prompt`), called where the app did something
  good; never build a "rate us" screen.
- Haptics through `haptic('success')` (`utils/haptics`). An animation
  that moves or scales checks `useReduceMotion()` (`hooks/`).

## Tests

`npm test` runs every `src/**/*.test.ts` with `node --test`: the
skins' contrast, the languages (same keys and `{{placeholders}}` in
every file of `i18n/locales/`) and the migrations on a fresh SQLite.
Code under test stays pure (no React or Expo imports); `@/` works
there as in the app. A new migration with a rule worth keeping (a unique
key, a cascade) gets a case in `services/db/migrations.test.ts`.

## Rules

- **Services own data access.** Only they call `getDb()` and contain
  SQL; screens use them through `useQuery`.
- **Migrations run by position.** Never edit, reorder or remove one
  that already ran.
- **Bind values** with `?`, never glue them into the SQL.
- **A feature that grows gets a folder**, `src/pages/<feature>/`,
  with the components, hooks and tests only it uses; what two
  features need moves to `components/`, `hooks/` or `services/`.
  Lint refuses a screen imported from those, another feature's
  folder from any file of a feature, and `../../`: import with `@/`
  ([code.md](../../code.md#structure)).
- **Every text goes through `t()`**, colors come from `useTheme()`.
  Prefer `components/ui` over new styles: `<T variant="h3">`,
  `<Card>`, `<Button>`; add a component there only once two screens
  need it.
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
