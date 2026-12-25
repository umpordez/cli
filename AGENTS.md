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
- **Markdown is `README.md`, `CHANGELOG.md`, `AGENTS.md` and
  `CLAUDE.md`** (a project also has `ROADMAP.md`, `STORE.md` with
  the store kit, and the `SKILL.md` of each skill). Never create another, and never write documentation
  unless the owner asks: say it in the reply or the commit.

```
cli.mjs                  commands and flags
create.mjs               the questions, writes a new project
add.mjs                  umpordez add: turns a piece on in a project
set.mjs                  umpordez set: changes a detail of a project
update.mjs               brings template changes into a project
render.mjs               project details → files. The only renderer
details.mjs              presets, defaults and validation of the answers
layers.mjs               variations of the template, flags for the docs
languages.mjs            languages that ship, i18n/locales/index.ts
template-variables.mjs   {{PLACEHOLDERS}}, theme colors, hosts and units
adopt.mjs                umpordez adopt: the release scripts alone, in a
                         project that did not come from here
run.mjs                  umpordez run: a script of the project, by name;
                         the release commands are some of them
build.mjs                production build, whole or one piece
skills.mjs               links .claude/skills to .agents/skills
brand.mjs, brand/        icons, logo and site images: styles, glyphs, fonts
template/                the full product, as real code
template/_layers/<name>/ files a layer adds or replaces
tests/                   npm test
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

## Recipes

**Change the template.** Edit `template/` like a normal app. Names that
vary are placeholders (`{{PROJECT_SLUG}}`), also in paths.

**Make a file or dependency optional.** A layer in `layers.mjs`:
`exclude`, `include` (a file inside an excluded folder that ships
after all), `patch` (edits a JSON), `reuse` (files of another app in a
different place) and files in `template/_layers/`.

**Put a line in a shared file for one piece.** A list or an import
that gains a line or two takes a block, in `.ts`, `.tsx` and `.js`
files as `//: if mcpServer` and `//: end`, each alone on its line, with
the flags of the docs; `.sample` files take `#: if` and `#: end`.
Anything longer is a file of its own, in a layer.

**Change the server of local-web.** It has the shape of the big one:
`server/core/` and `server/apps/{api,mcp,worker,shared}`. The log, the
redaction, the request line, the root, the version and the state folder
are the files of `template/server/`, `SHARED_CORE` in `layers.mjs`: a
change there reaches the three forms of server. What is its own is a
database that the command creates, migrations in plain SQL and no
login. `shared/` is what the server and the UI both need, so its alias
is `#contract/`, and `#shared/` is `server/apps/shared/`, as in every
server. `cli.ts` imports by relative path. A file that moves goes in
`LOCAL_WEB_MOVED` (`update.mjs`).

**Add an optional piece to local-web.** Layers replace whole files, and
a block in code is for a line or two. So the base has three lists that
are empty (`server/extras.ts`, `web/src/pages/extras.ts`,
`web/src/i18n/extras.ts`) and the layer of the piece replaces only
those: everything else it brings is new files. What a piece can give
the command (a subcommand, routes, a line of `status` and of `doctor`)
is `Extra` in `server/extra.ts`. A piece with `blocked` is an app of its
own: the plain command starts it next to the site, each a process in the
same terminal (`server/launch.ts`), unless `blocked` says why not. `local-web-worker` is the example:
the `worker` detail, `--worker` at create, `umpordez add worker`.
`local-web-mcp` is the other one: its command has a flag of its own,
a help of its own and runs without opening the database (`flags`,
`help`, `looks`), and it brings a second command, `tunnel`, whose flags
take a value (`values`). The three lists and `.env.sample` of a project with
both are in `local-web-worker-mcp`, and a test keeps them the sum of
the two: a third piece needs a better way than one layer per pair.

**Change a doc.** A project has six markdown files besides its skills,
all at the root of
`template/` (`PROJECT_DOCS` and `STORE_DOC` in
`template-variables.mjs`; local-web has its own `README.md` and
`AGENTS.md` in `_layers/local-web/`). One file serves every
combination of pieces through blocks; the flags are in `docFlags()`:

```md
<!-- if server !admin -->
Only for projects with a server and no admin webapp.
<!-- end -->
```

Blocks don't nest, and one line takes its condition at the end:

```md
| `ui/site/` | Public site <!-- if site --> |
the store listings in [STORE.md](./STORE.md), <!-- if storeKit -->
```

GitHub shows these files as they are, and a block between two rows of
a table cuts the table there. So a row, a list item or a line of a
paragraph that comes and goes carries its own condition (in a table,
inside the last cell), and a block holds whole paragraphs, whole
tables or a whole code fence, never part of one. `tests/docs.test.mjs`
reads the files as GitHub does, then renders every combination of
pieces and refuses a table without its header, a heading with nothing
under it, steps that skip a number and a sentence cut in the middle.
Another test checks that links and anchors resolve, that no absent
piece is mentioned and that no other markdown file exists.

**Change a skill.** They are `template/.agents/skills/<name>/SKILL.md`,
or in the layer of a piece of local-web, with the same conditions as the
docs. `AGENTS.md` is loaded in every task and a skill only when its
description fits, so a rule that one kind of task needs goes in the
skill, once: `AGENTS.md` keeps the row that points to it, and the steps
and tables stay in `README.md`, linked by section. How to write one is
the `keep-a-lesson` skill. A skill of one piece is an entry in
`PIECE_SKILLS` (`layers.mjs`). `tests/skills.test.mjs` checks the
header, the size, that each has its row, and that every file and
function named is in the project. Claude Code reads only
`.claude/skills/`, so `linkSkills()` (`skills.mjs`) puts there one link
per skill, at create and at update, the project's own included. npm
packages carry no links and the manifest hashes files, so the links are
made outside `renderTemplate()` and are not in the manifest.

**Change the MCP server.** It is always an app of the server,
`template/server/apps/mcp/`, over `core/`: what another app would need
too goes in `core/`, once. What differs is what is around it
(`components.mcp`, `hasMcpServer()`, `hasMcpApp()`; the flag
`mcpServer`, with `server` or `!server`, in the docs, the scripts and
the code; `mcpOnly` when the project is nothing else):

- With the APIs it is next to `apps/api` and `apps/site-api`, over the
  same Context and models, with personal tokens and HTTP only. What
  exists only for it is the list `MCP_APP` in `layers.mjs` (the model,
  the migration, the routes, the console task, the page of the admin,
  the tests): the `server-without-mcp` layer excludes it, and a new file
  of the app that lives outside `apps/mcp` and `tests/mcp` is a new line
  there. The `server-mcp` layer adds the scripts, the alias and the SDK.
  Its lines in shared files are `//: if mcpServer server` blocks.
- Without them (`--preset mcp`, or next to a site or a local app) the
  `server-mcp-only` layer takes the APIs and the database away and keeps
  the files of `MCP_ONLY_KEEPS`: the log, the `.env` and the runtime, the
  same ones. The layer brings the command (`apps/mcp/app.ts`: stdio and
  HTTP), a token or OAuth with `jose`, the example tools and a
  `package.json` that can be published. There `#core/` is `core/` for
  `tsx` and `tsc` (`paths`) and `dist/core/` once built (`imports`).

Its documentation is the `MCP server` section of the template's
`README.md`, and its rules are the `mcp-tool` skill: one of each, for
the two forms.
The protocol is the official SDK, used as little as possible;
`apps/mcp/runtime/` (`MCP_RUNTIME` in `layers.mjs`) is what puts it to
use. It exists once: the two forms ship it, and `local-web-mcp` reuses
it at the same path, with the SDK in the version of the
`package.json` of `server-mcp-only`. So it imports only its own files,
packages, and `#core/logger.js` and `#core/request-log.js`
(`LOG_CORE`), takes no placeholder, and passes the lint configs. A
change there needs the tests of three generated projects (`--preset
mcp`, `web --mcp` and `local-web --mcp`). In production both forms are
one more unit and one more host of the deploy kit, out of
`builds/server`; `umpordez build` copies what the `files` of a
`package.json` lists, when it has them. The suite installs nothing, so
after a change: generate, then
`npm i && npx tsc --noEmit && npm run lint && npm test` in `server/`.
The tests of the APIs need a migrated database.

**Change the deploy kit.** `template/misc/` (nginx before and after
the certificate, systemd units, logrotate), `template/scripts/setup.sh`,
`nginx.sh` (links the site, keeps the last one that passed), `cert.sh`
(the certificate: asks for it, checks what nginx serves) and
`deploy.sh`, and "Production" in `template/README.md`; the
`deploy-kit` layer ships what each piece needs to every project with
something to serve
(`hasDeploy()`). `.conf`, `.service`, `.sh` and `.sample` files take
the same blocks as the docs, written `#: if site !server` and
`#: end`. Hosts
and units come from one list each (`hostsFor()`, `unitsFor()` in
`template-variables.mjs`): nginx, certbot and the checks of
`deploy.sh` must name the same ones. `deploy.sh --only <piece>` is
the deploy of one piece (`api`, `site`, `admin`, `mcp`), the half on
the server of `umpordez release <piece>`: a piece is its units and its
hosts, and the migrations run only for `api`; it refuses `--build`.
Three rules hold, and
`tests/deploy.test.mjs` keeps them: `misc/nginx.conf` never goes in
before its certificate, and `nginx.sh` leaves `nginx -t` passing
whatever fails; a unit has no placeholder (user and node are the
`serverUser` and `nodePath` details) and `setup.sh` only writes the
server's own over them; the unit carries `NODE_ENV`, the port and the
public address, never a secret. The tests run the scripts on a fake
server (a folder for `/`, small scripts for sudo, nginx, certbot,
systemctl, curl): a new step needs its fake there.

**Move a template file.** Add it to `MOVED` in `update.mjs`, so
`update` carries the project's copy along, edited or not.

**Retire a template file.** Delete it. `update` removes a project's
copy only when nobody touched it, and says so; an edited one stays,
leaves the manifest and is listed at the end. `CHANGELOG.md`,
`ROADMAP.md` and `STORE.md` are filled in by the project
(`FILLED_IN_BY_THE_PROJECT`): once edited, `update` never overwrites
or asks about them.

**Add an endpoint.** The route in `template/server/apps/` and a row in
the API table of `template/README.md`; a test of the generated server
compares the two.

**Add a text.** The key in every `<code>.ts` of that app's
`i18n/locales/`. Layers have their own.

**Add a language.** One entry in `LANGUAGES` (`languages.mjs`) and a
`<code>.ts` next to each `en.ts` in `template/`. The tests list what is
missing. The entry names its store locales (`apple`, `play`): the
language also needs a block in the mobile app's `store.config.json`
and a folder in its `fastlane/metadata/android/`.

**Change the store kit.** The listings are files of the mobile app
(`store.config.json`, `fastlane/metadata/android/<locale>/`); the
`store-kit` layer keeps only the project's languages. The scripts that
read and send them are `template/scripts/check-store.mjs`,
`store-screenshots.mjs`, `store-creatives.mjs` (the App Store header and
search images, by the App Asset Library), `submit-review.mjs`
(`umpordez release mobile`, the only one that sends for review; the App Store Connect API is in
`scripts/store/apple.mjs`, with a key of the project or, without one,
the session of eas, taken from inside `eas-cli`), `play-listing.mjs` (paths and locale matching
in `scripts/store/lib.mjs`), `store-listing.mjs`, `pre-release.mjs`,
`archive-ios.sh`, `bump-version.sh`, `release-preflight.sh` and
`release.sh`. The ones that are commands are `RELEASE_SCRIPTS` in
`run.mjs`, and `RELEASE_KIT` in `adopt.mjs` is what a project that did
not come from here gets: a new release script goes there too, and in the
`no-store-kit` layer. The folder of the app is `UMPORDEZ_APP`, which the
CLI sets for a project with several (`details.mobileApps`), or
`{{MOBILE_DIR}}`: never `mobile/{{PROJECT_SLUG}}` in one of them. A script that can send refuses an argument it does not know. They find languages and images when they run, so a
project that adds a store locale by hand needs no new render. A test
runs them on a generated project, with a fake `ios/`: a starter text
is a `TODO`, which the preflight refuses and `check-store` only warns
about. What a release taught goes in `template/STORE.md` and in
"Release the app" of `template/README.md`.

**Change the GitHub release.** `template/scripts/github-release.mjs`
is `umpordez release github`: it pushes the tag of a version and
creates its release with `gh`, from that version's section of
`CHANGELOG.md`. `submit-review.mjs` ends with it. It is in
`RELEASE_KIT`, so `adopt` writes it, and it ships in every project: the
`no-store-kit` layer does not exclude it. Outside a project that has
it, the CLI runs its own copy, as it is in `template/scripts/`. So it
stays whole in one file: only `node:` imports and no placeholder. Its
flags are in "GitHub releases" of `README.md`, and
"Publish a version on GitHub" of `template/README.md` is what a project
reads.

**Add a question to create.** Default and validator in `details.mjs`,
the question in a group of `GROUPS` (`create.mjs`), the flag in
`FLAGS` (`details.mjs`), which also makes it a key of `umpordez set`.
A detail derived from another (bundle ids from the domain) is a
default in `resolveDetails()`: `set` moves it along only while it
still equals that default.

**Change the brand.** `brand.mjs` lists the files of each piece
(`mobileFiles`, `siteFiles`, `adminFiles`) and writes them; a style is
its entries in `brand/styles.mjs` (`BACKDROPS`, `ARTS`, `FLAT`,
`TEXT_ON` and the scales), a glyph an entry in `brand/marks.mjs`, a
color a line of `brandPalette()`. Letters are outlines in
`brand/fonts/*.json`, taken from OFL fonts (their licenses are next to
them), so nothing depends on the fonts of the machine: never put a
`<text>` in a drawing. These files are the one thing written outside
`renderTemplate()`; the manifest lists them under `brand` with the hash
of what was drawn, and only a file that still has that hash is drawn
again. After a change, look at the result: `tests/brand.test.mjs`
checks sizes, alpha and the Android safe zone, not taste.

**Change the mobile theme.** Skins are in the app's
`src/theme/colors.ts`; the first one takes its tones from
`mobileTones()` (`template-variables.mjs`), which fits them to that
skin's surfaces. Every skin passes the app's `colors.test.ts` (WCAG
AA), and `npm test` here runs it for many project colors: change a
surface of the first skin and `mobileTones()` together. Screens are
built from `src/components/ui`; add a component there only once two
screens need it.

## Check

`npm test` scaffolds every preset and checks: no placeholder left,
`update` changes nothing, languages, doc links, API reference and the
deploy kit (with `nginx -t` and `systemd-analyze verify` when the
machine has them). It doesn't compile the result. After changing template code, generate and
check the app you changed:

```bash
node cli.mjs create --preset saas --name "Test" --out /tmp/test --yes
cd /tmp/test/server && npm i && npx tsc --noEmit && npm run lint
```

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

**Change an import ban.** The borders of a generated project are the
`no-restricted-imports` entries of each package's `eslint.config`
(and of `_layers/local-web/`), described in the Structure section of
`template/AGENTS.md`. The suite installs nothing, so `import bans` in
`tests/scaffold.test.mjs` reads the imports of the generated files
instead, and applies each generated config (its plugins replaced by
empty ones) to the project's own imports and to a list of planted
ones: a new ban goes in the config, in `PLANTED` there and in the
table of that section, and only when the template already passes it. A group
is a gitignore pattern: an alias that starts with `#` is written
`\\#api/**`.

## Style

The Style and Structure sections of
[template/AGENTS.md](./template/AGENTS.md) apply here too, the five
structure rules included. The CLI is plain ESM JavaScript, with
no build step. Mobile dependencies follow the Expo SDK: check with
`npx expo install --check` in a generated app.

Here the feature folders are in `template/`: a piece is its folder
there, or a layer in `template/_layers/<name>/`. The CLI itself is one
file per command (`create.mjs`, `add.mjs`, `set.mjs`, `update.mjs`)
over shared ones (`render.mjs`, `details.mjs`, `layers.mjs`); what
two commands need is an export of one of those, or of `update.mjs`,
which owns the manifest. The two sides are the CLI and `template/`: the CLI reads
the template as files and never imports its code; the template never
imports the CLI. Names that carry a rule: `tests/*.test.mjs` (run by
`npm test`), `template/_layers/<name>/` (replaces or adds files when
its `when()` holds) and `{{PLACEHOLDER}}` in a path (renamed when
the project is written).

## Commits

The first line is short and lowercase: the area, a colon, what changed
(`manifest: the generated secrets are kept only when used`). Then a
blank line, and a body in plain sentences that tells it well: what
was wrong or wanted, what changed, what was left out. The story goes
in the body, never in a longer first line. A release is `<version>:`
and what it brings: the version in `package.json` and
`package-lock.json`, and a section in `CHANGELOG.md`. Once it is
pushed, `node cli.mjs release github` tags it `v<version>` and
publishes that section as its release on GitHub.
