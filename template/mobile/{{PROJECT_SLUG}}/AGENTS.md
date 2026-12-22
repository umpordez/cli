# mobile/{{PROJECT_SLUG}}/

Expo + React Native + TypeScript. People can use the app without an
account; signing in adds sync and premium.

```
App.tsx                      providers, fonts, splash, content sync
src/
├── config.ts                API address and what is on (logins, purchases)
├── routes/                  navigation (index.tsx), its types, and
│                            navigation.ts to open a screen from outside
├── pages/onboarding|auth|main/
├── contexts/AuthContext     login, tokens, anonymous use, premium
├── contexts/ThemeContext    skin + light / dark / system
├── contexts/DialogContext   confirm / alert / choose, in the app's look
├── theme/                   colors.ts: the skins, the first is the
│                            project color; contrast.ts and its test
├── components/ui/           T, Screen, Card, Row, Button…: the UI kit
├── components/              Sheet, ToastConfig, PremiumGate, pickers…
├── utils/                   date.ts (local days), async.ts (timeouts),
│                            haptics.ts, responsive.ts (tablet column)
├── hooks/useReduceMotion.ts the system's "reduce motion" setting
├── i18n/locales/            texts, one file per language
└── services/
    ├── api.ts, fetch-api.ts every call to the server
    ├── db/                  SQLite and its migrations
    ├── backup/              copy of the user's data on S3
    ├── content/             catalog published by the server
    ├── iap/                 purchases
    ├── health/              Apple Health / Health Connect
    └── notifications/       local notifications (our native code)
native/                      Swift and Kotlin sources, with a cookbook
plugins/                     Expo config plugins
```

## Commands

```bash
npm run ios                             # first run builds the app
npm run start                           # then this is enough
npm run typecheck && npm run lint && npm test   # before finishing
```

Helpers for devices, icons and versions are in
`scripts/`, at the project root:
[docs/scripts.md](../../docs/scripts.md).

## Navigation

```
first time  →  Welcome → Onboarding → FirstAction
afterwards  →  tabs: Home, Explore, Action, Library, Profile
               └─ modal with the login, opened from Profile or PremiumGate
```

## Add a screen

1. `src/pages/main/Thing.tsx`, typed with
   `NativeStackScreenProps<ParamList, 'Thing'>` and built from
   `components/ui`: `<Screen title back>` gives the header, lists are
   `<RowGroup>` of `<Row>`, an empty one is an `<EmptyState>`.
2. Its params in `src/routes/types.ts`, its entry in
   `src/routes/index.tsx`.
3. Its texts in every file of `src/i18n/locales/`.

## Where a new feature goes

A feature is a screen in the stack, opened from a row or a tile of an
existing tab; the center tab is the one main action. It gets its own
tab only when people open it every session: the bar holds five. Free
by default: wrap only the premium part in `<PremiumGate>`.

## Add data

1. Table: `src/services/db/migrations.ts`, listed in `USER_TABLES`
   (the user's: erased on logout, saved in the backup) or
   `SHARED_TABLES` (a cache that can be downloaded again).
2. A folder in `src/services/` with the reads and writes.
3. If it needs the server, the call goes in `services/api.ts`.
<!-- if server -->
   Endpoints: [`docs/api.md`](../../docs/api.md).
<!-- end -->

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

The onboarding and login screens are older than the kit and still
carry a few literals (the Apple and Google buttons, the option dots);
new screens don't.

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

- **Never require a login to enter the app.** Wrap premium parts in
  `<PremiumGate onUpgrade={…}>`.
- **Screens never call `getDb()`.** Services do.
- **Writes to the user's tables start with `demandSigned()`**, which
  stops them during a logout.
- **One refresh at a time.** Refresh tokens work once; keep the shared
  promise in `AuthContext`, or people get signed out at random.
- **A feature that grows gets a folder**, `src/pages/<feature>/`,
  with the components, hooks and tests only it uses; what two
  features need moves to `components/`, `hooks/` or `services/`.
  Lint refuses a screen imported from those, another feature's folder
  from any file of a feature, another package and `../../`: import
  with `@/` ([code.md](../../code.md#structure)).
- **Every text goes through `t()`**, colors come from `useTheme()`.
  New screens are built from `components/ui` (`<T>`, `<Card>`,
  `<Button>`, `<Screen>`).
- **Expo decides the native versions.** `npx expo install <pkg>` to add,
  `npx expo install --check` to verify.
- **Not an Expo Go app.** Packages with native code that Expo Go lacks
  are loaded with `try/require`, like `services/iap`.
- **Never `expo prebuild --clean`**: it deletes the native code. Use
  `npm run prebuild`, then `scripts/install-native.sh`.
<!-- if storeKit -->
- **Keep the `testID`s** of tabs (`tab-<route>`), the language and
  theme pickers and onboarding: the store screenshot flow
  (`scripts/screenshots.flow.yaml`) finds the screens by them.
- **The store listings are files here**: `store.config.json` (App
  Store) and `fastlane/metadata/android/` (Google Play). A change to
  what the app does is a change to them too;
  `scripts/check-store.mjs` checks the limits. The version moves only
  with `scripts/bump-version.sh`, which keeps `store.config.json` in
  step.
<!-- end -->
<!-- if !iap -->

Purchases are off (`IAP_ENABLED` in `src/config.ts`), so `PremiumGate`
shows everything unlocked. The comment there lists how to turn them on.
<!-- end -->
