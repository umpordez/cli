# Changelog

All notable changes to **{{PROJECT_NAME}}** (the mobile app). This is the
source of truth for what shipped; store "What's New" copy is derived from
it in [`docs/releases`](../../docs/releases/README.md).

Format loosely follows [Keep a Changelog](https://keepachangelog.com);
versions match `app.json` (`version` / `ios.buildNumber` /
`android.versionCode`).

## [Unreleased]

### Added
- First public build.

### Changed
-

### Fixed
-

<!--
When you cut a release:
  1. `../../scripts/bump-version.sh patch|minor|major`
  2. Move the items above under a new `## [x.y.z] - YYYY-MM-DD` heading.
  3. Reset [Unreleased] to empty Added/Changed/Fixed.
  4. Translate the highlights into What's New (store.config.json →
     releaseNotes) and the Play notes
     (fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt).
  5. `../../scripts/release.sh`; the order is in
     ../../docs/releases/README.md.
-->
