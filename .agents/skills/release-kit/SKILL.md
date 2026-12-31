---
name: release-kit
description: How the store kit and the GitHub release work, and which projects get them. Use before changing a release, store or version script in template/scripts, commands/release.mjs or commands/adopt.mjs.
---

# Change the release scripts

## Change the store kit

The listings are files of the mobile app (`store.config.json`,
`fastlane/metadata/android/<locale>/`); the `store-kit` layer keeps only
the project's languages. The scripts that read and send them are in
`template/scripts/store/`: `check-store.mjs`, `store-screenshots.mjs`,
`store-creatives.mjs` (the App Store header and search images, by the
App Asset Library), `play-listing.mjs`, `store-listing.mjs`, `lib.mjs`
(paths and locale matching), `google.mjs` (the Google Play API) and
`apple.mjs` (the App Store Connect API,
with a key of the project or, without one, the session of eas, taken
from inside `eas-cli`). The ones that cut and send a version are in
`scripts/release/`: `pre-release.mjs`, `release-preflight.sh`,
`archive-ios.sh`, `release-android.sh` and `submit-review.mjs`
(`umpordez release mobile`, the only one that sends for review).
`scripts/shots/` makes the images. The three folders are the store kit:
`no-store-kit` leaves them out whole, so a script that ships without it
goes in `scripts/app/`, as `bump-version.sh`. The ones that are commands
are `RELEASE_SCRIPTS` in `release.mjs`, and `RELEASE_KIT` in `adopt.mjs` is
what a project that did not come from here gets: a new release script
goes there too. The folder of the app is `UMPORDEZ_APP`, which the CLI
sets for a project with several (`details.mobileApps`), or
`{{MOBILE_DIR}}`: never `mobile/{{PROJECT_SLUG}}` in one of them. A
script that can send refuses an argument it does not know. They find
languages and images when they run, so a project that adds a store
locale by hand needs no new render. A test runs them on a generated
project, with a fake `ios/`: a starter text is a `TODO`, which the
preflight refuses and `check-store` only warns about. What a release
taught goes in `template/STORE.md` and in "Release the app" of
`template/README.md`.

## Change the GitHub release

`template/scripts/github-release.mjs` is `umpordez release github`: it
pushes the tag of a version and creates its release with `gh`, from that
version's section of `CHANGELOG.md`. `submit-review.mjs` ends with it.
It is in `RELEASE_KIT`, so `adopt` writes it, and it ships in every
project: it is alone in `scripts/`, outside the folders. Outside a
project that has it, the CLI runs its own copy, as it is in
`template/scripts/`. So it stays whole in one file: only `node:` imports
and no placeholder. Its flags are in "GitHub releases" of `README.md`,
and "Publish a version on GitHub" of `template/README.md` is what a
project reads.
