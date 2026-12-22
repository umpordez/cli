# Changelog

What shipped in {{PROJECT_NAME}}, newest first. Every change a person
would notice gets a line under `[Unreleased]`; a release moves them
under `## [<version>] - <date>`.
<!-- if mobile -->
Versions are the app's (`app.json`), moved only by
`./scripts/bump-version.sh`.
<!-- end -->
<!-- if storeKit -->
The store texts of a release (What's New, the Play notes) are written
from its section here, and `./scripts/release-preflight.sh` refuses a
version with no dated section.
<!-- end -->
<!-- if localWeb -->
Versions are the `version` of `package.json`.
<!-- end -->

## [Unreleased]

### Added
- First build.
