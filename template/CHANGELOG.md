# Changelog

What shipped in {{PROJECT_NAME}}, newest first. Every change a person
would notice gets a line under `[Unreleased]`; a release moves them
under `## [<version>] - <date>`.
That section is also what `umpordez release github` publishes as the
release of the version on GitHub.
Versions are the app's (`app.json`), moved only by <!-- if mobile -->
`./scripts/app/bump-version.sh`. <!-- if mobile -->
The store texts of a release (What's New, the Play notes) are written <!-- if storeKit -->
from its section here, and `./scripts/release/release-preflight.sh` refuses a <!-- if storeKit -->
version with no dated section. <!-- if storeKit -->
Versions are the `version` of `package.json`. <!-- if localWeb -->

## [Unreleased]

### Added
- First build.
