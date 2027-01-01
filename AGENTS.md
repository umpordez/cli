# umpordez CLI

Generates and updates projects (server, admin, site, mobile) from
`template/`. Guide for coding agents and contributors; `CLAUDE.md` only
imports this file.

Three rules come first, here and in every project the template makes:

- **No comments in code.** What a line cannot say goes in a name or in
  the commit body. Every generated `eslint.config` refuses one
  (`local/no-comments`). The CLI has no lint, so here `npm test` holds
  it: `tests/comments.mjs` reads every file of each generated project.
  Render directives are not comments: `#: if`, `//: if`,
  `<!-- if -->`.
- **No em dash, no en dash,** in code, texts or docs, and no hyphen
  joining two parts of a sentence: write a comma, a colon or a new
  sentence. Every generated `eslint.config` refuses the two characters
  (`local/no-dashes`), and `npm test` reads every tracked file here
  but the glyph tables in `brand/fonts/`.
- **Markdown is `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`,
  `AGENTS.md` and `CLAUDE.md`** (a project also has `ROADMAP.md`, `STORE.md` with
  the store kit, and the `SKILL.md` of each skill). Never create another, and never write documentation
  unless the owner asks: say it in the reply or the commit.

```
cli.mjs                  commands and flags
commands/                one file per command
  create.mjs             the questions, writes a new project
  add.mjs                umpordez add: turns a piece on in a project
  set.mjs                umpordez set: changes a detail of a project
  brand.mjs              umpordez brand: another look or logo, redrawn
  update.mjs             brings template changes into a project
  adopt.mjs              umpordez adopt: the release scripts alone, in a
                         project that did not come from here
  run.mjs                umpordez run: a script of the project, by name
  release.mjs            release, push and archive: the store and GitHub
                         scripts, and the pieces of the server
  build.mjs              production build, whole or one piece
  builds.mjs             the builds repository: start, push, install
  help.mjs               the texts of --help
core/                    what the commands share
  render.mjs             project details → files. The only renderer
  details.mjs            presets, defaults and validation of the answers
  questions.mjs          what create asks, by group
  create-summary.mjs     what create shows before and after
  flags.mjs              what a project has, and the flags for the docs
  components.mjs         folders, root files, hosts and units of each piece
  layers.mjs             variations of the template
  languages.mjs          languages that ship, i18n/locales/index.ts
  template-variables.mjs {{PLACEHOLDERS}}
  theme.mjs              theme colors, from the color of the project
  manifest.mjs           reads and writes .umpordez/manifest.json
  change-details.mjs     a detail that changes, for set and brand
  terminal.mjs           the colors of the terminal, and how a command stops
  sync/                  brings a project in line with the template: renders
                         again and compares, for update, add, set and brand.
                         `moves.mjs` has the template files that changed place
  builds/                a class for each piece that is built, and the
                         install of its production dependencies
brand/                   icons, logo and site images: styles, glyphs, fonts.
                         It only draws, and imports nothing of core/
template/                the full product, as real code
template/_layers/<name>/ files a layer adds or replaces
tests/                   npm test
bin/                     node bin/build.mjs: the executables of the five
                         systems, or only the ones it is given, as in
                         macos-arm64. .github/workflows/ makes them for
                         each release
```

## How a project is made

```
answers → resolveDetails() → renderTemplate() → files + manifest
```

`.umpordez/manifest.json` saves the details and a hash of each file.
`update`, `add` and `set` render again from it and compare: a file
nobody touched is updated, an edited one is kept or asked about.

So **the same details must always give the same files**. Never write to
a project outside `renderTemplate()`, and give new details a default
that keeps old manifests working (`detailsFromManifest`).

## Skills

How to change each thing is a skill, in
`.agents/skills/<name>/SKILL.md`. Open the one of your task before the
first edit.

| Before you | Read |
|---|---|
| Change what `template/` generates: a file, a layer, a text, a language, a question, an import ban | [template-change](./.agents/skills/template-change/SKILL.md) |
| Change a doc or a skill of the template | [template-docs](./.agents/skills/template-docs/SKILL.md) |
| Change `local-web` or one of its pieces | [local-web-pieces](./.agents/skills/local-web-pieces/SKILL.md) |
| Change the MCP server | [mcp-server](./.agents/skills/mcp-server/SKILL.md) |
| Change nginx, systemd, a certificate, a deploy | [deploy-kit](./.agents/skills/deploy-kit/SKILL.md) |
| Change a release, store or version script | [release-kit](./.agents/skills/release-kit/SKILL.md) |
| Change an icon, a logo, a skin, a color | [brand-and-theme](./.agents/skills/brand-and-theme/SKILL.md) |
| Write or change any code | [code-style](./template/.agents/skills/code-style/SKILL.md), [simple-code](./template/.agents/skills/simple-code/SKILL.md) |
| Look for a bug | [fix-bug](./template/.agents/skills/fix-bug/SKILL.md) |

## Check

`npm test` scaffolds every preset and checks: no placeholder left,
`update` changes nothing, languages, doc links, API reference and the
deploy kit (with `nginx -t` and `systemd-analyze verify` when the
machine has them). It doesn't compile the result:
`.github/workflows/tests.yml` does, for each kind of project, on every
pull request. Before that, after changing template code, generate and
check the app you changed:

```bash
node cli.mjs create --preset saas --name "Test" --out /tmp/test --yes
cd /tmp/test/server && npm i && npx tsc --noEmit && npm run lint
```

What a person can leave out has its own layer, and is checked without
it: `--without apple,google,iap` at create. A line of the workflow has
each combination.

The mobile app has tests of its own (`npm test` in it): run them for
the `local` and the `saas` presets, their screens and data differ.

| Preset | Has |
|---|---|
| `local` | mobile, data only on the device |
| `local-web` | one package: command + API + UI over the local PostgreSQL; `--worker` adds a second process, `--mcp` an MCP server |
| `mobile-api` | mobile + server |
| `web` | server + admin + site |
| `saas` | everything |
| `mcp` | `server/` with `core/` and `apps/mcp/` only, no database: an MCP server, stdio and HTTP; `--mcp` or `umpordez add mcp` puts it in any of the others. `local-web` has its own piece |

## Style

The [code-style](./template/.agents/skills/code-style/SKILL.md) and
[project-structure](./template/.agents/skills/project-structure/SKILL.md)
skills of the template apply here too. The CLI is plain ESM
JavaScript, with no build step. Mobile dependencies follow the Expo
SDK: check with `npx expo install --check` in a generated app.

Here the feature folders are in `template/`: a piece is its folder
there, or a layer in `template/_layers/<name>/`. The CLI itself is one
file per command in `commands/`, over `core/`: what two commands need
goes in `core/`, which never imports a command. The two sides are the CLI and `template/`: the CLI reads
the template as files and never imports its code; the template never
imports the CLI. Names that carry a rule: `tests/*.test.mjs` (run by
`npm test`), `template/_layers/<name>/` (replaces or adds files when
its `when()` holds) and `{{PLACEHOLDER}}` in a path (renamed when
the project is written).

## Commits

The first line is short and lowercase: the area, a colon, what changed
(`manifest: the generated secrets are kept only when used`). Most
commits are only that line. A body is for the reason, when the diff
does not show it: one to three short lines. It never retells the diff,
the tests or what was left alone.

A release is `<version>:` and what it brings: the version in
`package.json` and `package-lock.json`, and a section in
`CHANGELOG.md`. Once it is pushed, `node cli.mjs release github` tags
it `v<version>` and publishes that section as its release on GitHub.
