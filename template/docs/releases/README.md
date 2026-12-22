# Store release notes

How a release of {{PROJECT_NAME}} goes, and the texts each one needs
for the **Apple App Store** (*What's New in This Version*) and **Google
Play** (*Release notes*).

## How a release goes

One command checks and then says what is next, with the version's
numbers: `./scripts/release.sh`. The order, as it works:

1. **Bump.** `./scripts/bump-version.sh patch|minor|major`, or
   `<version> <build>`. It moves `package.json`, `app.json`,
   `store.config.json` (`apple.version`), `android/app/build.gradle`,
   every `Info.plist` and the app's `project.pbxproj` together. To
   replace a build that was already uploaded, bump only the build
   (`./scripts/bump-version.sh 1.2.0 8`): a version code Play has
   seen can never be used again, and App Store Connect wants a new
   build number too.
2. **Texts.** Move `[Unreleased]` of the
   [changelog](../../mobile/{{PROJECT_SLUG}}/CHANGELOG.md) under
   `## [<version>] - <date>`. Write What's New in `store.config.json`
   (`releaseNotes`, per locale) and the Play notes in
   `fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt`.
3. **Pods.** `cd mobile/{{PROJECT_SLUG}}/ios && pod install`, after a
   bump or a new native package.
4. **Check.** `./scripts/release.sh` runs
   `./scripts/release-preflight.sh` and stops when a check fails.
5. **iOS build.** Open `mobile/{{PROJECT_SLUG}}/ios/<Name>.xcworkspace`
   in Xcode, **never the `.xcodeproj`**: the project alone has no
   Pods, and the archive stops with a hundred "module map file …
   Expo.modulemap not found". Product → Archive → Distribute App →
   App Store Connect. (Or `eas build --platform ios --profile
   production` and `eas submit`.)
6. **App Store listing.** `./scripts/release.sh --listing`, or
   `eas metadata:push` inside `mobile/{{PROJECT_SLUG}}` (eas-cli 28 or
   newer): texts, screenshots, categories, review contact. The age
   rating is answered by hand in App Store Connect
   ([store.md](../store.md#only-in-the-consoles)). Then attach the
   build and send the version for review.
7. **Android build.** `./scripts/release.sh --android` (which is
   `./scripts/release-android.sh`): builds the `.aab`, sends it to the
   internal track and writes the release notes of its version code.
   **The first release of a new app is uploaded by hand** in the Play
   Console; the API only works from the second one on.
8. **Play listing.** `node scripts/play-listing.mjs` (it goes with
   `--listing` too), then `--check` to see what Play has. Promote the
   internal release to production in the Play Console.

Nothing is sent without its flag, and nothing here sends a version for
review or to production: that click is yours.

Where each text is:

| Text | File | Sent by |
|---|---|---|
| App Store listing and What's New | `store.config.json` → `apple.info.<locale>` | `eas metadata:push` |
| Play listing | `fastlane/metadata/android/<locale>/*.txt` | `play-listing.mjs` |
| Play release notes | `fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt` | `release-android.sh` |

Both folders are in `mobile/{{PROJECT_SLUG}}/`. The sections below are
where the texts are drafted.

## Limits

Character limits to respect:

- **Apple — Promotional Text**: max **170 chars** per language. Evergreen
  blurb above the description; updatable without a build.
- **Apple — "What's New"**: max **4000 chars** per language. Roomy; use a
  structured highlights + fixes block. App Store Connect has no "What's
  New" for an app's first version, and `eas metadata:push` leaves it
  out then.
- **Google Play — release notes**: max **500 chars per language**, one
  `changelogs/<versionCode>.txt` per locale. Keep each language tight
  and benefit-first. (By hand in the console, paste the locale-tagged
  block below: Play parses the `<locale>` tags.)

Primary market is Brazil, so **pt-BR is the lead copy**; en mirrors it.
Source of truth for what shipped:
[`CHANGELOG.md`](../../mobile/{{PROJECT_SLUG}}/CHANGELOG.md).

House style: never a hyphen as a separator; use `;` `,` `.` instead.

Each release also gets its own file next to this one, `<version>.md`
(e.g. `1.0.0.md`): build numbers, what changed, the device checks and
the submission steps, the go/no-go for that version. This page keeps
the store texts.

---

## App Store — Promotional Text (≤170 chars / language)

Evergreen marketing blurb shown above the description. Not tied to a build
— update anytime. Order: pt-BR, en.

```

```

```

```

---

## App Store — "What's New" (≤4000 chars / language)

Per release. Lead with the biggest user-facing win. Order: pt-BR, en.

```
Novidades desta versão:

•
•

Correções e melhorias de estabilidade.
```

```
What's new in this version:

•
•

Fixes and stability improvements.
```

---

## Google Play — Release notes (≤500 chars / language)

Paste the whole block; Play parses the locale tags.

```
<pt-BR>
•
•
Correções e melhorias.
</pt-BR>
<en-US>
•
•
Fixes and improvements.
</en-US>
```
