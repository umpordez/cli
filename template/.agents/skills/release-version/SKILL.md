---
name: release-version
description: Takes a version out, from the changelog to where people get it. Use when asked to release, publish, ship, bump the version, write release notes, or send the app to the stores.
---

# Release a version

A number that went out never comes back. Prepare everything, show it,
and let the owner say when to send.

1. Everything is committed and the checks of `AGENTS.md` pass.
2. Read `[Unreleased]` in `CHANGELOG.md` against
   `git log <last tag>..`. Each line says what a person notices, not
   which file changed. That text becomes the description on GitHub.
3. Pick the number: patch fixes, minor adds, major breaks something
   that people have to act on.
4. Follow the section of the piece, with `--dry` first where it exists.

| Piece | Section of the README |
|---|---|
| The app, in both stores | [Release the app](../../../README.md#release-the-app) <!-- if mobile --> |
| The server and the sites | [Every deploy after](../../../README.md#every-deploy-after), [One piece alone](../../../README.md#one-piece-alone) <!-- if deploy --> |
| The version on GitHub | [Publish a version on GitHub](../../../README.md#publish-a-version-on-github) <!-- if !localWeb --> |
| The package on npm and the version on GitHub | [Publish it](../../../README.md#publish-it) <!-- if localWeb --> |

## Ask before

These leave this computer, and nothing brings them back. Run one only
when the owner asked for that one:

- `umpordez release github`, unless it is with `--dry`.
- `npm publish`. <!-- if localWeb -->
- `umpordez pre-release`: it also sends the texts to the stores. <!-- if storeKit -->
- `umpordez push` and `umpordez release mobile`: the binaries, then the <!-- if storeKit -->
  review. <!-- if storeKit -->
- `umpordez build` and `umpordez release <piece>`: they push to the <!-- if deploy -->
  builds repository. <!-- if deploy -->

<!-- if server mobile -->

## The server goes first

Old versions of the app stay on phones for months. Deploy an API that
answers both, then send the app that needs it.

<!-- end -->
<!-- if storeKit -->

## The version of the app

It moves only with `scripts/app/bump-version.sh`, which writes it
everywhere. A build number that a store has seen is spent: to replace a
binary, raise the build.

<!-- end -->
