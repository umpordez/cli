---
name: mobile-screen
description: The rules of the mobile app, its screens, data on the device, theme and native code. Use before changing anything in mobile/, such as a screen, a component, a SQLite table, a color, a notification, an Expo package or a permission.
---

# Work in the mobile app

[Mobile app](../../../README.md#mobile-app) in the README has the
folders and the steps to add a screen and data. Open only that section.
Paths below are inside `mobile/{{PROJECT_SLUG}}/`.

## Screens

- Build from `src/components/ui`. Add a component there only once two
  screens need it.
- Every text goes through `t()`, every color comes from `useTheme()`.
  No color literal in `src/pages/` or `src/components/`: a one-off alpha
  is `tint(colors.primary, 0.4)`.
- An icon is one of `lucide-react-native`, never an emoji.
- A confirmation is `useDialog()`, never `Alert.alert`, and its buttons
  are verbs. What can be undone is not asked: do it, then `showUndo()`.
- A new feature is a screen in the stack, opened from an existing tab.
  It gets a tab only when people open it every session.
- Whatever the person creates can be deleted where it is listed.
- An animation that moves checks `useReduceMotion()`.
- A store rating is asked only by `noteHappyMoment()`.

## Data

- A screen never opens the database: a service in `src/services/` does,
  and binds values with `?`.
- Migrations run by position: never edit, reorder or remove one that
  already ran. Phones out there jump several versions at once.
- A migration with a rule worth keeping gets a case in
  `src/services/db/migrations.test.ts`.
- Code under test stays pure: no React and no Expo in it. Put the rule
  in a file of its own, as `src/services/review-prompt-plan.ts`.
- A write checks `isDbSigned()` first, as `setPref()` does: without a <!-- if fullApp -->
  login it is dropped, in silence. <!-- if fullApp -->
  Use it only in data that belongs to an account. What people make <!-- if fullApp -->
  before signing in is written as in `src/services/items.ts`. <!-- if fullApp -->
- Never require a login to enter the app. <!-- if fullApp -->
- What is paid goes inside `<PremiumGate>`, and nothing else does. <!-- if iap -->
- One refresh at a time: refresh tokens work once, so keep the shared <!-- if fullApp -->
  promise in `src/services/session/session.ts`. <!-- if fullApp -->

## Theme

`src/theme/colors.test.ts` checks the contrast (WCAG 2.2). When it
fails, change lightness or saturation, never the hue. Ink on a solid
`primary` is `onPrimary`, on the gradient `onHero`. Inputs are outlined
with `borderStrong`; `border` is for dividers.

## Native

- Expo decides the native versions: `npx expo install <pkg>`, never a
  bump by hand.
- Never a bare `expo prebuild` and never `--clean`: they delete the
  native code. Use `./scripts/app/prebuild.sh`.
- A package whose native side Expo Go lacks is loaded with
  `try/require`.

<!-- if storeKit -->

## What the stores see

- Keep the `testID`s of the tabs (`tab-<route>`), of the language and
  theme pickers and of the onboarding: the screenshots find the screens
  by them.
- The listings are files of the app (`store.config.json`,
  `fastlane/metadata/android/`). A change to what the app does is a
  change to them, and to [STORE.md](../../../STORE.md).
- A new permission or a new kind of data also changes the privacy
  answers in both stores: say it in the reply.

<!-- end -->
