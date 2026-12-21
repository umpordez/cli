# mobile/{{PROJECT_SLUG}}/

Expo + React Native + TypeScript. People can use the app without an
account; signing in adds sync and premium.

```
App.tsx                      providers, fonts, splash, content sync
src/
├── config.ts                API address and what is on (logins, purchases)
├── routes/                  navigation (index.tsx) and its types
├── pages/onboarding|auth|main/
├── contexts/AuthContext     login, tokens, anonymous use, premium
├── contexts/ThemeContext    skin + light / dark / system
├── theme/colors.ts          the skins; the first is the project color
├── components/ui/           T, Card, Button, Screen…: the UI kit
├── components/              ThemePicker, PremiumGate, LanguagePicker…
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
npm run typecheck && npm run lint       # before finishing
```

Helpers for devices, icons and versions are in
[`../../scripts`](../../scripts/README.md).

## Navigation

```
first time  →  Welcome → Onboarding → FirstAction
afterwards  →  tabs: Home, Explore, Action, Library, Profile
               └─ modal with the login, opened from Profile or PremiumGate
```

## Add a screen

1. `src/pages/main/Thing.tsx`, typed with
   `NativeStackScreenProps<ParamList, 'Thing'>`.
2. Its params in `src/routes/types.ts`, its entry in
   `src/routes/index.tsx`.
3. Its texts in every file of `src/i18n/locales/`.

## Add data

1. Table: `src/services/db/migrations.ts`, listed in `USER_TABLES`
   (the user's: erased on logout, saved in the backup) or
   `SHARED_TABLES` (a cache that can be downloaded again).
2. A folder in `src/services/` with the reads and writes.
3. If it needs the server, the call goes in `services/api.ts`.
<!-- if server -->
   Endpoints: [`docs/api.md`](../../docs/api.md).
<!-- end -->

## Rules

- **Never require a login to enter the app.** Wrap premium parts in
  `<PremiumGate onUpgrade={…}>`.
- **Screens never call `getDb()`.** Services do.
- **Writes to the user's tables start with `demandSigned()`**, which
  stops them during a logout.
- **One refresh at a time.** Refresh tokens work once; keep the shared
  promise in `AuthContext`, or people get signed out at random.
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
<!-- end -->
<!-- if !iap -->

Purchases are off (`IAP_ENABLED` in `src/config.ts`), so `PremiumGate`
shows everything unlocked. The comment there lists how to turn them on.
<!-- end -->
