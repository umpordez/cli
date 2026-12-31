---
name: template-change
description: How to change what the template generates, from a file or a dependency to a language or a question of create. Use before adding, moving, retiring or making optional anything in template/, layers.mjs, details.mjs or languages.mjs.
---

# Change what the template generates

## Edit a file

Edit `template/` like a normal app. Names that
vary are placeholders (`{{PROJECT_SLUG}}`), also in paths.

## Make a file or dependency optional

A layer in `layers.mjs`:
`exclude`, `include` (a file inside an excluded folder that ships
after all), `patch` (edits a JSON), `reuse` (files of another app in a
different place) and files in `template/_layers/`.

## Put a line in a shared file for one piece

A list or an import
that gains a line or two takes a block, in `.ts`, `.tsx` and `.js`
files as `//: if mcpServer` and `//: end`, each alone on its line, with
the flags of the docs; `.sample` files take `#: if` and `#: end`.
Anything longer is a file of its own, in a layer.

## Move a template file

Add it to `MOVED` in `core/update/moves.mjs`, so
`update` carries the project's copy along, edited or not.

## Retire a template file

Delete it. `update` removes a project's
copy only when nobody touched it, and says so; an edited one stays,
leaves the manifest and is listed at the end. `CHANGELOG.md`,
`ROADMAP.md` and `STORE.md` are filled in by the project
(`FILLED_IN_BY_THE_PROJECT`): once edited, `update` never overwrites
or asks about them.

## Add an endpoint

The route in `template/server/apps/` and a row in
the API table of `template/README.md`; a test of the generated server
compares the two.

## Add a text

The key in every `<code>.ts` of that app's
`i18n/locales/`. Layers have their own.

## Add a language

One entry in `LANGUAGES` (`languages.mjs`) and a
`<code>.ts` next to each `en.ts` in `template/`. The tests list what is
missing. The entry names its store locales (`apple`, `play`): the
language also needs a block in the mobile app's `store.config.json`
and a folder in its `fastlane/metadata/android/`.

## Add a question to create

Default and validator in `details.mjs`,
the question in a group of `GROUPS` (`create.mjs`), the flag in
`FLAGS` (`details.mjs`), which also makes it a key of `umpordez set`.
A detail derived from another (bundle ids from the domain) is a
default in `resolveDetails()`: `set` moves it along only while it
still equals that default.

## Change an import ban

The borders of a generated project are the
`no-restricted-imports` entries of each package's `eslint.config`
(and of `_layers/local-web/`), described in the `project-structure`
skill of the template. The suite installs nothing, so `import bans` in
`tests/scaffold.test.mjs` reads the imports of the generated files
instead, and applies each generated config (its plugins replaced by
empty ones) to the project's own imports and to a list of planted
ones: a new ban goes in the config, in `PLANTED` there and in the
table of that skill, and only when the template already passes it. A group
is a gitignore pattern: an alias that starts with `#` is written
`\\#apps/**`.

## Change a rule of style

What a machine can check is in the five `eslint.config` files
(`server/`, `ui/admin/`, `ui/site/`, the mobile app and
`_layers/local-web/`), the same in all: `SHAPES` and the entries around
`curly`. `NESTED` (no function inside another) is only where
there is no React: `server/`, `ui/site/` and the server side of
`_layers/local-web/`. `strictness` in `tests/scaffold.test.mjs` lists the rules each
one must have. The rest is the `code-style` skill of the template. A
rule goes in only once the template passes it: generate, install and
lint a project of each preset.
